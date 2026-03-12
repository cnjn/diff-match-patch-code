import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int n = sc.nextInt(); // 数组大小
        int q = sc.nextInt(); // 查询次数

        long currentSum = 0;
        int zeroCount = 0;
        for (int i = 0; i < n; i++) {
            long val = sc.nextLong();
            if (val == 0) {
                zeroCount++;
            } else {
                currentSum += val;
            }
        }
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < q; i++) {
            long l = sc.nextLong();
            long r = sc.nextLong();
            long minRes = currentSum + (long)zeroCount * l;
            long maxRes = currentSum + (long)zeroCount * r;
            sb.append(minRes).append(" ").append(maxRes).append("");
        }
        System.out.print(sb.toString());
    }
}