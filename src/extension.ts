import * as vscode from 'vscode';
import DiffMatchPatch from 'diff-match-patch';

const dmp = new DiffMatchPatch();

// 预设的"标准答案"代码
let STANDARD_CODE = `import sys

def solve():
    # 1. 读取矩阵大小 n
    line = sys.stdin.readline()
    if not line:
        return
    try:
        n = int(line.strip())
    except ValueError:
        return

    # 2. 读取矩阵数据
    matrix = []
    for _ in range(n):
        matrix.append(sys.stdin.readline().strip())

    # 3. 构建二维前缀和数组 prefix_sum
    prefix_sum = [[0] * (n + 1) for _ in range(n + 1)]

    for i in range(1, n + 1):
        for j in range(1, n + 1):
            val = 1 if matrix[i-1][j-1] == '1' else -1
            prefix_sum[i][j] = (val + prefix_sum[i-1][j] + prefix_sum[i][j-1] - prefix_sum[i-1][j-1])

    for k in range(1, n + 1):
        if k % 2 != 0:
            print(0)
            continue

        count = 0
        for i in range(1, n - k + 2):
            for j in range(1, n - k + 2):
                r, c = i + k - 1, j + k - 1
                region_total = (prefix_sum[r][c] - prefix_sum[i-1][c] - prefix_sum[r][j-1] + prefix_sum[i-1][j-1])
                if region_total == 0:
                    count += 1
        print(count)

if __name__ == "__main__":
    solve()
`;

let aSTANDARD_CODE = `import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);

        int n = sc.nextInt();
        int q = sc.nextInt();

        long currentSum = 0;
        int zeroCount = 0;

        // 1. 预处理数组
        for (int i = 0; i < n; i++) {
            long val = sc.nextLong();
            if (val == 0) {
                zeroCount++;
            } else {
                currentSum += val;
            }
        }

        // 2. 响应查询
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < q; i++) {
            long l = sc.nextLong();
            long r = sc.nextLong();

            long minRes = currentSum + (long)zeroCount * l;
            long maxRes = currentSum + (long)zeroCount * r;

            sb.append(minRes).append(" ").append(maxRes).append("\n");
        }

        // 使用 StringBuilder 一次性输出，防止频繁 IO 导致超时
        System.out.print(sb.toString());
    }
}`;

let isEnabled = false;
let statusBarItem: vscode.StatusBarItem;
let typeCommandDisposable: vscode.Disposable | null = null;

export function activate(context: vscode.ExtensionContext) {
    console.log('代码大王已激活！');

    statusBarItem = vscode.window.createStatusBarItem(
        vscode.StatusBarAlignment.Right,
        100
    );
    statusBarItem.command = 'diff-match-patch-code.toggle';
    updateStatusBar();
    statusBarItem.show();

    const toggleCommand = vscode.commands.registerCommand(
        'diff-match-patch-code.toggle',
        () => {
            isEnabled = !isEnabled;
            updateStatusBar();

            if (isEnabled) {
                startIntercepting(context);
                vscode.window.showInformationMessage('🎉 代码大王已开启！');
            } else {
                stopIntercepting();
                vscode.window.showInformationMessage('代码大王已关闭');
            }
        }
    );

    context.subscriptions.push(toggleCommand, statusBarItem);
}

function updateStatusBar() {
    if (isEnabled) {
        statusBarItem.text = '$(zap) 代码大王: 开';
        statusBarItem.backgroundColor = new vscode.ThemeColor('statusBarItem.warningBackground');
        statusBarItem.tooltip = '点击关闭';
    } else {
        statusBarItem.text = '$(code) 代码大王: 关';
        statusBarItem.backgroundColor = undefined;
        statusBarItem.tooltip = '点击开启';
    }
}

/**
 * 规范化代码：移除注释，但保留结构
 */
function normalizeCode(code: string): string {
    return code.split('\n').map(line => {
        const trimmed = line.trim();
        // 注释行变成空行
        if (trimmed.startsWith('#') || trimmed.startsWith('//')) {
            return '';
        }
        return line;
    }).join('\n');
}

/**
 * 获取当前行的缩进长度
 */
function getCurrentIndentLength(code: string, cursorPos: number): number {
    const before = code.slice(0, cursorPos);
    const lines = before.split('\n');
    const currentLine = lines[lines.length - 1];
    const match = currentLine.match(/^[ \t]*/);
    return match ? match[0].replace(/\t/g, '    ').length : 0;
}

/**
 * 获取目标位置所在行的缩进长度
 */
function getTargetIndentLength(code: string, pos: number): number {
    // 找到该位置所在行的开头
    let lineStart = pos;
    while (lineStart > 0 && code[lineStart - 1] !== '\n') {
        lineStart--;
    }
    
    let indent = 0;
    for (let i = lineStart; i < code.length && (code[i] === ' ' || code[i] === '\t'); i++) {
        indent += code[i] === '\t' ? 4 : 1;
    }
    return indent;
}

/**
 * 检查当前行是否只有空白
 */
function isCurrentLineEmpty(code: string, cursorPos: number): boolean {
    const before = code.slice(0, cursorPos);
    const lines = before.split('\n');
    const currentLine = lines[lines.length - 1];
    return currentLine.trim() === '';
}

/**
 * 统计用户代码末尾的换行数量
 */
function countUserTrailingNewlines(code: string): number {
    let count = 0;
    for (let i = code.length - 1; i >= 0; i--) {
        if (code[i] === '\n') {
            count++;
        } else if (code[i] === ' ' || code[i] === '\t') {
            // 空格和tab不算，继续往前找
            continue;
        } else {
            break;
        }
    }
    return count;
}

/**
 * 从标准代码的指定位置开始，统计需要多少连续换行
 */
function countRequiredNewlinesAt(code: string, pos: number): number {
    let count = 0;
    for (let i = pos; i < code.length; i++) {
        if (code[i] === '\n') {
            count++;
        } else {
            break;
        }
    }
    return count;
}

interface PredictionResult {
    action: 'type' | 'delete' | 'none';
    char?: string;
}

/**
 * 计算下一步操作 - 直接利用 diff 结果
 */
function computeNextAction(currentCode: string, cursorPos: number): PredictionResult {
    if (!STANDARD_CODE) {
        return { action: 'none' };
    }

    const codeBeforeCursor = currentCode.slice(0, cursorPos);
    const normalizedCurrent = normalizeCode(codeBeforeCursor);
    const normalizedTarget = normalizeCode(STANDARD_CODE);

    // 计算 diff
    const diffs = dmp.diff_main(normalizedCurrent, normalizedTarget);
    dmp.diff_cleanupSemantic(diffs);

    // 遍历 diff，找到第一个需要处理的操作
    for (const [op, text] of diffs) {
        if (op === 0) {
            // EQUAL: 匹配的部分，继续找
            continue;
        } else if (op === -1) {
            if (['', '\n', '\n\n', '\n\n\n', '\n\n\n\n', '\n\n\n\n\n'].indexOf(text) !== -1){
                continue;
            }
            // DELETE: 用户多输入了，需要删除
            // 但如果多的是换行符，让用户保留（用户可以多换行）
            if (text.trim() === '' && text.includes('\n')) {
                continue;
            }
            return { action: 'delete' };
        } else if (op === 1) {
            if (['\n', '\n\n', '\n\n\n', '\n\n\n\n', '\n\n\n\n\n'].indexOf(text) !== -1){
                continue;
            }
            // INSERT: 需要补充的内容
            const nextChar = text[0];
            
            // 如果需要补充的是换行符
            if (nextChar === '\n') {
                // 统计需要多少连续换行
                let requiredNewlines = 0;
                for (const ch of text) {
                    if (ch === '\n') requiredNewlines++;
                    else break;
                }
                
                // 统计用户已有多少换行
                const userNewlines = countUserTrailingNewlines(codeBeforeCursor);
                
                // 用户换行不够，等待
                if (userNewlines <= requiredNewlines) {
                    return { action: 'none' };
                }
                
                // 用户换行够了，找下一个非空白字符
                let i = 0;
                while (i < text.length && (text[i] === '\n' || text[i] === ' ' || text[i] === '\t')) {
                    i++;
                }
                
                if (i < text.length) {
                    // 检查缩进
                    const currentIndent = getCurrentIndentLength(currentCode, cursorPos);
                    let targetIndent = 0;
                    for (let j = 0; j < text.length && (text[j] === ' ' || text[j] === '\t'); j++) {
                        targetIndent += text[j] === '\t' ? 4 : 1;
                    }
                    // 找到换行后的缩进
                    const afterNewline = text.slice(text.lastIndexOf('\n') + 1);
                    targetIndent = 0;
                    for (const ch of afterNewline) {
                        if (ch === ' ') targetIndent++;
                        else if (ch === '\t') targetIndent += 4;
                        else break;
                    }
                    
                    if (currentIndent > targetIndent) {
                        return { action: 'delete' };
                    } else if (currentIndent < targetIndent) {
                        return { action: 'type', char: ' ' };
                    }
                    
                    // 缩进正好，返回第一个非空白字符
                    for (const ch of afterNewline) {
                        if (ch !== ' ' && ch !== '\t') {
                            return { action: 'type', char: ch };
                        }
                    }
                }
                
                return { action: 'none' };
            }
            
            // 如果需要补充的是空格（缩进）
            if (nextChar === ' ' || nextChar === '\t') {
                const currentLineIsEmpty = isCurrentLineEmpty(currentCode, cursorPos);
                if (currentLineIsEmpty) {
                    const currentIndent = getCurrentIndentLength(currentCode, cursorPos);
                    let targetIndent = 0;
                    let i = 0;
                    for (; i < text.length && (text[i] === ' ' || text[i] === '\t'); i++) {
                        targetIndent += text[i] === '\t' ? 4 : 1;
                    }
                    
                    if (currentIndent > targetIndent) {
                        return { action: 'delete' };
                    } else if (currentIndent < targetIndent) {
                        return { action: 'type', char: '    ' };
                    } else if (i < text.length) {
                        return { action: 'type', char: text[i] };
                    }
                }
            }
            
            // 普通字符
            return { action: 'type', char: nextChar };
        }
    }

    return { action: 'none' };
}

function startIntercepting(context: vscode.ExtensionContext) {
    if (typeCommandDisposable) {
        typeCommandDisposable.dispose();
    }

    typeCommandDisposable = vscode.commands.registerCommand('type', async (args: { text: string }) => {
        if (!isEnabled) {
            await vscode.commands.executeCommand('default:type', args);
            return;
        }

        const editor = vscode.window.activeTextEditor;
        if (!editor) {
            await vscode.commands.executeCommand('default:type', args);
            return;
        }

        const inputText = args.text;
        const document = editor.document;
        const position = editor.selection.active;
        const currentCode = document.getText();
        const cursorOffset = document.offsetAt(position);

        // 计算下一步操作
        const result = computeNextAction(currentCode, cursorOffset);

        // 回车、Tab、空格直接放行
        if (inputText === '\n' || inputText === '\r\n' || inputText === '\t' || inputText === ' ') {
            await vscode.commands.executeCommand('default:type', args);
            return;
        }

        // 根据预测结果执行操作
        switch (result.action) {
            case 'delete':
                await vscode.commands.executeCommand('deleteLeft');
                break;
            case 'type':
                if (result.char) {
                    await vscode.commands.executeCommand('default:type', { text: result.char });
                } else {
                    await vscode.commands.executeCommand('default:type', args);
                }
                break;
            case 'none':
            default:
                // 不做任何事（等待用户换行等）
                break;
        }
    });

    context.subscriptions.push(typeCommandDisposable);
}

function stopIntercepting() {
    if (typeCommandDisposable) {
        typeCommandDisposable.dispose();
        typeCommandDisposable = null;
    }
}

export function deactivate() {
    stopIntercepting();
}
