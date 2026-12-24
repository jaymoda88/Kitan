const vscode = require('vscode');
const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');

const DIRECTIVES = [
  'if', 'elseif', 'else', 'for', 'while', 'switch', 'case', 'default', 'end',
  'set', 'do', 'js', 'include', 'dialog', 'mount', 'layout', 'theme',
  'scene', 'cast', 'emote', 'actor', 'show', 'hide', 'look', 'click',
  'need', 'cost', 'quiet', 'group', 'args', 'content',
  'replace', 'append', 'remove', 'live', 'timer', 'every', 'stop', 'after',
  'audio', 'playlist', 'bgm', 'ambient', 'sfx', 'remember', 'forget', 'restart', 'advance', 'effect',
];

function findProjectRoot(filePath) {
  let dir = path.dirname(filePath);
  for (let i = 0; i < 8; i++) {
    if (fs.existsSync(path.join(dir, 'kitan.json')) || fs.existsSync(path.join(dir, 'mise.json')) || fs.existsSync(path.join(dir, 'game.js')) || fs.existsSync(path.join(dir, 'story'))) {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return path.dirname(filePath);
}

function walkKitanFiles(root) {
  const found = [];
  const visit = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.name === 'dist') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) visit(full);
      else if (/\.(?:kitan|mise|md)$/i.test(entry.name)) found.push(full);
    }
  };
  visit(root);
  return found;
}

function collectPassagesAndVars(root) {
  const passages = new Map();
  const vars = new Set();
  for (const file of walkKitanFiles(root)) {
    const text = fs.readFileSync(file, 'utf8');
    const lines = text.split(/\r?\n/);
    lines.forEach((line, index) => {
      const m = /^::\s+([^\[\r\n]+?)(?:\s+\[[^\]]+\])?\s*$/.exec(line);
      if (m) passages.set(m[1].trim(), { file, line: index });
      for (const v of line.matchAll(/\$[\w\p{L}]+/gu)) vars.add(v[0]);
    });
  }
  return { passages, vars };
}

function activate(context) {
  const diagnostics = vscode.languages.createDiagnosticCollection('kitan');
  context.subscriptions.push(diagnostics);

  const selector = { language: 'kitan' };

  // 大綱：列出所有 :: 段落
  context.subscriptions.push(
    vscode.languages.registerDocumentSymbolProvider(selector, {
      provideDocumentSymbols(doc) {
        const list = [];
        for (let i = 0; i < doc.lineCount; i++) {
          const line = doc.lineAt(i);
          const m = /^::\s+([^\[\r\n]+?)(?:\s+\[([^\]]+)\])?\s*$/.exec(line.text);
          if (!m) continue;
          const pos = new vscode.Position(i, 0);
          list.push(new vscode.DocumentSymbol(m[1].trim(), m[2] ? `[${m[2]}]` : '', vscode.SymbolKind.Function, line.range, new vscode.Range(pos, pos)));
        }
        return list;
      },
    }),
  );

  // 跳轉定義：-> 段落、[[...|段落]]、@include/@dialog 段落
  context.subscriptions.push(
    vscode.languages.registerDefinitionProvider(selector, {
      provideDefinition(doc, position) {
        const line = doc.lineAt(position.line).text;
        const patterns = [
          /->\s*([^\s\]@]+)/g,
          /@(?:include|dialog)\s+([^\s]+)/g,
          /\[\[[^\]|>-]*(?:->|\|)([^\]\[]+)\]\]/g,
        ];
        let target = null;
        for (const re of patterns) {
          for (const m of line.matchAll(re)) {
            const start = m.index + m[0].lastIndexOf(m[1]);
            if (position.character >= start && position.character <= start + m[1].length) {
              target = m[1].trim();
              break;
            }
          }
          if (target) break;
        }
        if (!target) return null;
        const { passages } = collectPassagesAndVars(findProjectRoot(doc.uri.fsPath));
        const hit = passages.get(target);
        return hit ? new vscode.Location(vscode.Uri.file(hit.file), new vscode.Position(hit.line, 0)) : null;
      },
    }),
  );

  // 自動補全：@指令、$變數、-> 段落
  context.subscriptions.push(
    vscode.languages.registerCompletionItemProvider(
      selector,
      {
        provideCompletionItems(doc, position) {
          const before = doc.lineAt(position.line).text.slice(0, position.character);
          const root = findProjectRoot(doc.uri.fsPath);
          const { passages, vars } = collectPassagesAndVars(root);
          if (/(?:->|@(?:include|dialog)\s+)$/.test(before) || /(?:->|@(?:include|dialog)\s+)[^\s]*$/.test(before)) {
            return [...passages.keys()].map((name) => new vscode.CompletionItem(name, vscode.CompletionItemKind.Reference));
          }
          if (/\$[\w\p{L}]*$/u.test(before)) {
            return [...vars].map((name) => new vscode.CompletionItem(name, vscode.CompletionItemKind.Variable));
          }
          if (/^\s*@[\w]*$/.test(before)) {
            return DIRECTIVES.map((name) => new vscode.CompletionItem(name, vscode.CompletionItemKind.Keyword));
          }
          return [];
        },
      },
      '@',
      '$',
      '>',
      ' ',
    ),
  );

  const runCheck = (targetUri) => {
    const fsPath = targetUri?.fsPath ?? vscode.window.activeTextEditor?.document.uri.fsPath;
    if (!fsPath) return;
    const root = findProjectRoot(fsPath);
    const cliCandidates = [
      path.resolve(__dirname, '../../tools/cli.js'),
      path.join(root, 'node_modules/kitan/tools/cli.js'),
    ];
    const cli = cliCandidates.find((one) => fs.existsSync(one));
    const cmd = cli ? process.execPath : 'kitan';
    const args = cli ? [cli, 'check', root, '--runs', '10', '--steps', '80'] : ['check', root, '--runs', '10', '--steps', '80'];
    execFile(cmd, args, { cwd: root, timeout: 15000 }, (_err, stdout, stderr) => {
      diagnostics.clear();
      const byFile = new Map();
      for (const line of `${stdout}\n${stderr}`.split(/\r?\n/)) {
        const m = /^[✗・]\s+([^:\s]+):(\d+)\s+(.+)$/.exec(line.trim());
        if (!m) continue;
        const [, rel, lineStr, message] = m;
        const full = fs.existsSync(path.join(root, rel)) ? path.join(root, rel) : path.join(root, 'story', rel);
        if (!fs.existsSync(full)) continue;
        const severity = line.trim().startsWith('✗') ? vscode.DiagnosticSeverity.Error : vscode.DiagnosticSeverity.Warning;
        const row = Math.max(0, Number(lineStr) - 1);
        const diag = new vscode.Diagnostic(new vscode.Range(row, 0, row, 120), message, severity);
        diag.source = 'kitan check';
        if (!byFile.has(full)) byFile.set(full, []);
        byFile.get(full).push(diag);
      }
      for (const [file, list] of byFile) diagnostics.set(vscode.Uri.file(file), list);
    });
  };

  context.subscriptions.push(
    vscode.commands.registerCommand('kitan.check', () => runCheck()),
    vscode.workspace.onDidSaveTextDocument((doc) => {
      if (doc.languageId === 'kitan' || path.basename(doc.uri.fsPath) === 'game.js') runCheck(doc.uri);
    }),
  );
}

function deactivate() {}

module.exports = { activate, deactivate };
