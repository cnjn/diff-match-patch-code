import sys

def solve():
    line = sys.stdin.readline()
    if not line:
        return

    try:
        n = int(line.strip())
    except ValueError:
        return

    matrix = []
    for _ in range(n):
        matrix.append(sys.stdin.readline().strip())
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