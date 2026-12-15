const questions = [
  {
    title: "C 언어 · 포인터", prompt: "다음 코드에서 출력되는 한 줄을 쓰시오.",
    material: "int a[] = {2, 4, 6, 8};\nint *p = a;\n\nint x = *p++;\nint y = (*p)++;\nint z = *++p;\n\nprintf(\"%d %d %d %d\\n\", x, y, z, a[1]);",
    hint: "p++는 이동하기 전의 주소를 사용하고, ++p는 이동한 뒤의 주소를 사용합니다. (*p)++는 가리키는 원소의 값을 증가시킵니다.",
    answer: "2 4 6 5",
    explain: "x는 a[0]을 읽은 뒤 p를 a[1]로 이동시킵니다. y는 a[1]의 기존 값 4를 읽고 그 원소를 5로 바꿉니다. z는 p를 a[2]로 이동시킨 뒤 6을 읽습니다."
  },
  {
    title: "SQL · 그룹 집계", prompt: "다음 쿼리의 결과를 한 행씩 쓰시오. 열 이름은 생략해도 됩니다.",
    material: "DEPT  SALARY\nA     100\nA     NULL\nB     200\nB     300\nC     NULL\n\nSELECT DEPT, COUNT(*) AS N, COUNT(SALARY) AS M\nFROM EMP\nGROUP BY DEPT\nHAVING COUNT(*) >= 2\nORDER BY DEPT;",
    hint: "COUNT(*)는 모든 행을 세고 COUNT(열)는 해당 열의 NULL을 제외합니다. HAVING은 그룹을 걸러냅니다.",
    answer: "A 2 1\nB 2 2",
    explain: "A는 두 행 중 하나만 급여가 있고, B는 두 행 모두 급여가 있습니다. C는 전체 행이 하나라 HAVING 조건에서 제외됩니다."
  },
  {
    title: "Java · 상속", prompt: "다음 프로그램에서 출력되는 네 줄을 순서대로 쓰시오.",
    material: "class Parent {\n    int n = 10;\n    void show() { System.out.println(n); }\n}\nclass Child extends Parent {\n    int n = 20;\n    @Override\n    void show() {\n        System.out.println(n);\n        System.out.println(super.n);\n    }\n}\npublic class Main {\n    public static void main(String[] args) {\n        Parent p = new Child();\n        System.out.println(p.n);\n        p.show();\n        System.out.println(((Child) p).n);\n    }\n}",
    hint: "필드 접근은 참조 표현식의 선언 타입을 기준으로 하고, 오버라이드된 인스턴스 메서드는 실제 객체 타입을 기준으로 호출합니다.",
    answer: "10\n20\n10\n20",
    explain: "p.n은 Parent의 필드입니다. p.show()는 Child의 메서드를 실행하며 Child와 Parent의 n을 차례로 읽습니다. 캐스팅 후에는 Child의 필드에 접근합니다."
  },
  {
    title: "Python · 리스트", prompt: "다음 코드에서 출력되는 세 줄을 순서대로 쓰시오.",
    material: "a = [1, 2, 3]\nb = a\nc = a[:]\n\nb[0] = 9\nc.append(4)\na = a + [5]\n\nprint(a)\nprint(b)\nprint(c)",
    hint: "b = a는 같은 리스트를 가리킵니다. a[:]는 리스트 전체를 얕게 복사합니다.",
    answer: "[9, 2, 3, 5]\n[9, 2, 3]\n[1, 2, 3, 4]",
    explain: "b[0]을 바꾸면 a가 바라보는 기존 리스트도 바뀝니다. a + [5]는 새 리스트를 만들고 b는 기존 리스트를 계속 가리킵니다. c는 b[0]을 바꾸기 전에 복사한 리스트입니다."
  },
  {
    title: "데이터베이스 · 트랜잭션", prompt: "계좌 이체 중 출금 직후 오류가 발생해 DBMS가 출금 내역을 취소했습니다. 트랜잭션의 연산이 전부 반영되거나 전부 취소되는 ACID 특성의 이름을 쓰시오.",
    hint: "ACID는 원자성, 일관성, 격리성, 지속성의 약자입니다.",
    answer: "원자성", aliases: ["atomicity", "원자성(atomicity)"],
    explain: "출금과 입금이 하나의 트랜잭션이므로 일부만 반영되면 안 됩니다. 지속성(영속성)은 커밋한 결과가 장애 이후에도 보존되는 성질입니다."
  },
  {
    title: "네트워크 · 서브넷", prompt: "192.168.10.77/26이 속한 서브넷의 네트워크 주소, 브로드캐스트 주소, 할당 가능한 첫 호스트 주소와 마지막 호스트 주소를 순서대로 쓰시오.",
    hint: "/26은 호스트 비트가 6개입니다. 마지막 옥텟에서 64개 주소씩 구간을 나누어 보세요.",
    answer: "192.168.10.64\n192.168.10.127\n192.168.10.65 ~ 192.168.10.126",
    explain: "77은 64~127 구간에 있습니다. 처음과 끝을 각각 네트워크와 브로드캐스트에 쓰고 그 사이를 호스트에 할당합니다."
  },
  {
    title: "소프트웨어 테스트 · 경계값", prompt: "정수 나이가 18세 이상 65세 이하일 때만 가입할 수 있습니다. 하한과 상한 각각의 경곗값과 바로 아래·위 값을 모두 오름차순으로 쓰시오.",
    hint: "정수 경계 b에 대해 b−1, b, b+1을 고릅니다.",
    answer: "17, 18, 19, 64, 65, 66",
    explain: "하한 18 주변은 17, 18, 19이고, 상한 65 주변은 64, 65, 66입니다. 17세와 66세는 가입이 거부됩니다."
  },
  {
    title: "운영체제 · 페이지 교체", prompt: "빈 프레임 3개에서 LRU로 다음 참조를 처리합니다. 빈 프레임에 적재할 때도 페이지 부재로 셉니다. 총 페이지 부재 횟수와 마지막에 남는 페이지 번호 3개를 오름차순으로 쓰시오.",
    material: "1 → 2 → 3 → 1 → 4 → 2 → 5 → 1",
    hint: "페이지를 참조할 때마다 최근 사용 순서를 갱신합니다. 프레임이 꽉 차면 마지막 사용 시점이 가장 오래된 페이지를 교체합니다.",
    answer: "7\n1, 2, 5",
    explain: "네 번째 참조만 적중합니다. 최근 사용 순서로 보면 이후 4, 2, 5, 1을 처리한 상태는 각각 [4, 1, 3], [2, 4, 1], [5, 2, 4], [1, 5, 2]입니다."
  },
  {
    title: "데이터베이스 · 정규화", prompt: "1. 학번 → 학생이름은 어떤 종류의 함수 종속인가요?\n2. 제2정규형을 만족하는 두 릴레이션의 속성과 각각의 기본키를 쓰시오.",
    material: "수강(학번, 과목코드, 학생이름, 성적)\n유일한 후보키 (학번, 과목코드)\n\n학번 → 학생이름\n(학번, 과목코드) → 성적\n\n모든 속성값은 원자값입니다.",
    hint: "2NF는 후보키에 속하지 않는 속성이 후보키의 일부에 종속되는 경우를 제거합니다. 각 속성을 결정하는 데 어떤 열이 필요한지 확인하세요.",
    answer: "부분 함수 종속\n수강(학번, 과목코드, 성적), 기본키 (학번, 과목코드)\n학생(학번, 학생이름), 기본키 학번",
    explain: "학번만으로 학생이름이 결정되므로 부분 함수 종속입니다. 성적은 학번과 과목코드의 조합으로 결정됩니다. 수강의 학번으로 학생 릴레이션을 참조할 수 있습니다.",
    manual: true
  }
];
