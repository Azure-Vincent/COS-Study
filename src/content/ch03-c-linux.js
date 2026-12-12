const pointerProgram = String.raw`#include <stdio.h>

int main(void) {
    int x = 10;
    int *p = &x;          /* p holds the ADDRESS of x */
    *p = 20;              /* write 20 into the box p points at */
    printf("x = %d, *p = %d\n", x, *p);

    int a[4] = {1, 2, 3, 4};
    int *q = a;           /* array name decays to &a[0] */
    q++;                  /* move forward ONE int (4 bytes) */
    printf("*q = %d, q[1] = %d, *(a+3) = %d\n", *q, q[1], *(a + 3));
    printf("sizeof(a) = %zu, sizeof(q) = %zu\n", sizeof(a), sizeof(q));
    return 0;
}`;

const pcbProgram = String.raw`#include <stdio.h>
#include <stdlib.h>
#include <string.h>

struct pcb {              /* a toy "process control block" */
    int pid;
    char name[16];
    struct pcb *next;     /* for a linked list of PCBs */
};

int main(void) {
    struct pcb *head = NULL;
    for (int i = 1; i <= 3; i++) {
        struct pcb *n = malloc(sizeof *n);   /* ask the heap for space */
        if (n == NULL) { perror("malloc"); return 1; }
        n->pid = 100 + i;                    /* -> means (*n).pid */
        snprintf(n->name, sizeof n->name, "proc%d", i);
        n->next = head;                      /* push on front */
        head = n;
    }
    for (struct pcb *c = head; c != NULL; c = c->next)
        printf("%d %s\n", c->pid, c->name);
    while (head) {                           /* free everything we malloc'd */
        struct pcb *dead = head;
        head = head->next;
        free(dead);
    }
    printf("strlen(\"hello\") = %zu, sizeof(\"hello\") = %zu\n",
           strlen("hello"), sizeof("hello"));
    return 0;
}`;

const fnPtrProgram = String.raw`#include <stdio.h>

int add(int a, int b) { return a + b; }
int mul(int a, int b) { return a * b; }

int main(void) {
    int (*op)(int, int);     /* op: pointer to a function taking two ints */
    op = add; printf("%d\n", op(3, 4));
    op = mul; printf("%d\n", op(3, 4));
    return 0;
}`;

const makefile = `CC       = gcc
CFLAGS   = -Wall -Wextra -g

prog: main.o util.o
\t$(CC) $(CFLAGS) -o prog main.o util.o

main.o: main.c util.h
\t$(CC) $(CFLAGS) -c main.c

util.o: util.c util.h
\t$(CC) $(CFLAGS) -c util.c

clean:
\trm -f prog *.o`;

const crashProgram = String.raw`#include <stdio.h>
int sum(int *arr, int n) {
    int s = 0;
    for (int i = 0; i < n; i++) s += arr[i];
    return s;
}
int main(void) {
    int *data = NULL;            /* BUG: never allocated */
    printf("%d\n", sum(data, 3));
    return 0;
}`;

const crashGdb = `Program received signal SIGSEGV, Segmentation fault.
0x000055555555517c in sum (arr=0x0, n=3) at crash.c:4
4           for (int i = 0; i < n; i++) s += arr[i];
#0 0x000055555555517c in sum (arr=0x0, n=3) at crash.c:4
#1 0x00005555555551b7 in main () at crash.c:9
(gdb) print arr
$2 = (int *) 0x0`;

const leakProgram = String.raw`#include <stdlib.h>
#include <string.h>
int main(void) {
    char *buf = malloc(8);
    strcpy(buf, "1234567");    /* 7 chars + '\0' = 8 bytes: OK     */
    buf = malloc(16);          /* BUG: first block is now lost     */
    free(buf);
    return 0;
}`;

const leakOutput = `==309== 8 bytes in 1 blocks are definitely lost in loss record 1 of 1
==309==    at 0x4846828: malloc (in /usr/libexec/valgrind/vgpreload_memcheck-amd64-linux.so)
==309==    by 0x10917E: main (leak.c:4)
==309== LEAK SUMMARY:
==309==    definitely lost: 8 bytes in 1 blocks`;

export default {
  id: 'ch03',
  number: 3,
  slug: 'c-and-linux',
  title: 'C and Linux survival kit',
  unit: 'Foundations',
  summary: `The C and Linux you'll need for OS work: pointers, arrays, structs, malloc/free, strings, function pointers, gcc and make, the shell, man pages, gdb and valgrind.`,
  bigIdea: `<p>Operating systems are written in C, and OS projects are almost always done in C on Linux. C is a "close to the metal" language. It hands you direct access to memory addresses (<b>pointers</b>), and it never does anything behind your back: nothing cleans up memory for you, and nothing checks that an array index is in range. That power is exactly why kernels use it, and it's also why C bugs can be so confusing.</p>
<p>If Python is an automatic car, then C is a stick shift with no seatbelt alarm. This chapter only covers the C and Linux you actually need for this course.</p>`,
  objectives: [
    'Explain variables, addresses and pointers, and predict what code using <code>&amp;</code>, <code>*</code>, pointer arithmetic and arrays will print.',
    'Use structs, <code>-&gt;</code>, <code>malloc</code>/<code>free</code> and C strings the right way, and spot leaks, overflows and dangling pointers.',
    `Read and write function pointers, and explain why kernels use whole tables of them.`,
    'Compile with gcc, explain the preprocessor/compiler/linker stages, and predict what <code>make</code> will rebuild.',
    `Get around with the basic shell commands and man page sections, track down a crash with gdb, and find a leak with valgrind.`,
  ],
  sections: [
    {
      id: 'ch03-types',
      number: '3.1',
      title: 'Types, variables and memory',
      blocks: [
        {
          type: 'definitions',
          title: 'Key terms',
          items: [
            { term: 'Variable', html: `A named box in memory. Its <b>type</b> tells you how big the box is and how to read its bits. On 64-bit Linux you'll usually see <code>char</code> = 1 byte, <code>int</code> = 4, <code>long</code> = 8, <code>double</code> = 8, and any pointer = 8.` },
            { term: 'Address', html: `The number of a box's first byte. <code>&amp;x</code> means "the address of x".` },
            { term: 'Pointer', html: `A variable whose value is an address. <code>int *p</code> declares <code>p</code> as "a pointer to an int". <code>*p</code> (<b>dereference</b>) means "the int sitting at the address in p".` },
            { term: 'NULL', html: `A special pointer value (address 0) that means "points to nothing". If you dereference it, your program crashes with a <b>segmentation fault</b>.` },
            { term: 'Stack vs heap', html: `Local variables live on the <b>stack</b> and disappear on their own when the function returns. Memory you get from <code>malloc</code> lives on the <b>heap</b> and sticks around until you call <code>free</code>.` },
          ],
        },
        {
          type: 'table',
          caption: 'Typical sizes on 64-bit Linux',
          headers: ['Type', 'Size (bytes)'],
          rows: [
            ['<code>char</code>', '1'],
            ['<code>int</code>', '4'],
            ['<code>long</code>', '8'],
            ['<code>double</code>', '8'],
            ['any pointer (<code>int *</code>, <code>char *</code>, <code>struct pcb *</code>, …)', '8'],
          ],
        },
        {
          type: 'note',
          title: 'Why every pointer is 8 bytes',
          html: `A pointer stores an address, and on a 64-bit machine an address is a 64-bit (8-byte) number. It doesn't matter what kind of thing lives at that address. The pointer's <em>type</em> (<code>int *</code> vs <code>char *</code>) doesn't change its size; it just tells the compiler how to read the bytes at that address and how far <code>p + 1</code> moves.`,
        },
        {
          type: 'note',
          title: 'Why the segfault on NULL',
          html: `The OS leaves the page containing address 0 unmapped on purpose. Touching it causes a trap (an illegal memory access), and the kernel reacts by sending the process the SIGSEGV signal, which by default kills it with "Segmentation fault".`,
        },
        {
          type: 'check',
          question: `A function declares <code>int count = 0;</code> as a local and then returns. What happens to <code>count</code>?`,
          choices: [
            { text: 'It stays on the heap until the program calls free.', correct: false, why: `Locals live on the stack, not the heap. Only malloc'd memory needs free.` },
            { text: 'Its stack space is reclaimed automatically; any pointer to it becomes dangling.', correct: true, why: `Right. The stack frame goes away when the function returns, and the next call will reuse that memory.` },
            { text: 'It keeps its value for the next call.', correct: false, why: `That's only true of <code>static</code> locals, and those live in the data segment, not on the stack.` },
          ],
        },
      ],
    },
    {
      id: 'ch03-pointers',
      number: '3.2',
      title: 'Pointers and arrays',
      blocks: [
        {
          type: 'code',
          language: 'c',
          code: pointerProgram,
          output: `x = 20, *p = 20
*q = 2, q[1] = 3, *(a+3) = 4
sizeof(a) = 16, sizeof(q) = 8`,
        },
        {
          type: 'figure',
          html: `<div class="diagram grid" data-cols="5">
  <div class="cell muted">address</div><div class="cell">2000</div><div class="cell accent">2004</div><div class="cell">2008</div><div class="cell">2012</div>
  <div class="cell muted">element</div><div class="cell">a[0] = 1</div><div class="cell accent">a[1] = 2 ← q after q++</div><div class="cell">a[2] = 3 = q[1]</div><div class="cell">a[3] = 4 = *(a+3)</div>
</div>`,
          caption: 'The array a in memory (assuming a[0] sits at 2000). Each int takes 4 bytes, so neighboring elements are 4 addresses apart.',
        },
        {
          type: 'example',
          title: 'Worked example 3.1: reading the pointer program line by line',
          steps: [
            `<code>int x = 10;</code> makes a 4-byte box holding 10. Let's say it's at address 1000.`,
            `<code>int *p = &amp;x;</code> makes <code>p</code> hold 1000. Now <code>p</code> "points to" <code>x</code>.`,
            `<code>*p = 20;</code> means "go to address 1000 and put 20 there", so <code>x</code> is now 20. That's why <code>x</code> and <code>*p</code> both print 20.`,
            `<code>int a[4] = {1,2,3,4};</code> makes four ints sitting right next to each other. If <code>a[0]</code> is at 2000, then <code>a[1]</code> is at 2004, <code>a[2]</code> at 2008 and <code>a[3]</code> at 2012.`,
            `<code>int *q = a;</code>: when you use an array name in an expression, it <b>decays</b> into the address of its first element, so <code>q</code> = 2000.`,
            `<code>q++;</code>: pointer arithmetic moves by whole elements, not bytes. So <code>q</code> becomes 2000 + 1×sizeof(int) = 2004, the address of <code>a[1]</code>.`,
            `<code>*q</code> = <code>a[1]</code> = 2. <code>q[1]</code> means <code>*(q+1)</code>, the element at 2008, which is <code>a[2]</code> = 3. <code>*(a+3)</code> = <code>a[3]</code> = 4.`,
            `<code>sizeof(a)</code> = 4 elements × 4 bytes = 16, because <code>a</code> really is an array. <code>sizeof(q)</code> = 8, because <code>q</code> is just a pointer (an address). Arrays aren't pointers, even though array names turn into pointers in most expressions. This one trips a lot of people up.`,
          ],
        },
        {
          type: 'keyIdea',
          title: 'Indexing is pointer arithmetic',
          html: `For any pointer or array <code>p</code> and integer <code>i</code>, <code>p[i]</code> is defined as <code>*(p + i)</code>, and <code>p + i</code> means "the address <code>i</code> <em>elements</em> past <code>p</code>", i.e. <code>p</code> + i × sizeof(*p) bytes. That's why <code>q[1]</code> after <code>q++</code> is <code>a[2]</code>, and why <code>p[-1]</code> is perfectly legal when <code>p</code> points into the middle of an array.`,
        },
        {
          type: 'reveal',
          prompt: `Say <code>p</code> is an <code>int *</code> holding 1000. What are <code>p</code>, <code>*p</code> and <code>&amp;p</code>?`,
          answer: `<code>p</code> is the address stored in p (1000). <code>*p</code> is the int at that address. <code>&amp;p</code> is the address of the pointer variable itself, which lives somewhere else in memory, and its type is <code>int **</code>.`,
        },
        {
          type: 'check',
          question: `A <code>double *d</code> holds address 3000. What address does <code>d + 2</code> hold?`,
          choices: [
            { text: '3002', correct: false, why: `Pointer arithmetic counts in elements, not bytes.` },
            { text: '3016', correct: true, why: `Right. 3000 + 2 × sizeof(double) = 3000 + 2 × 8 = 3016.` },
            { text: '3008', correct: false, why: `That's d + 1 (one double over).` },
          ],
        },
      ],
    },
    {
      id: 'ch03-structs',
      number: '3.3',
      title: 'Structs, malloc/free and strings',
      blocks: [
        {
          type: 'p',
          html: `A <b>struct</b> bundles related fields into one type. The OS keeps a struct for every process (the PCB, Chapter 4). <code>p-&gt;field</code> is just shorthand for <code>(*p).field</code>.`,
        },
        {
          type: 'code',
          language: 'c',
          code: pcbProgram,
          output: `103 proc3
102 proc2
101 proc1
strlen("hello") = 5, sizeof("hello") = 6`,
        },
        {
          type: 'note',
          title: 'Why the list prints 103, 102, 101',
          html: `Every new node gets pushed onto the <em>front</em>: <code>n-&gt;next = head; head = n;</code>. After i = 1 the list is 101; after i = 2 it's 102 → 101; after i = 3 it's 103 → 102 → 101. So walking from <code>head</code> prints the newest one first. The last <code>while</code> loop grabs <code>head-&gt;next</code> before freeing each node, because once you've called <code>free(dead)</code> you're not allowed to read <code>dead-&gt;next</code>.`,
        },
        {
          type: 'figure',
          html: `<div class="diagram flow">
  <div class="cell muted">head</div><div class="arrow">→</div>
  <div class="cell accent">pid 103<small>"proc3"</small></div><div class="arrow">next →</div>
  <div class="cell">pid 102<small>"proc2"</small></div><div class="arrow">next →</div>
  <div class="cell">pid 101<small>"proc1"</small></div><div class="arrow">next →</div>
  <div class="cell muted">NULL</div>
</div>`,
          caption: 'The linked list of toy PCBs after the first loop finishes.',
        },
        {
          type: 'keyIdea',
          title: 'Strings in C',
          html: `A C string is just an array of <code>char</code> that ends with the <b>null terminator</b> <code>'\\0'</code> (a byte with value 0). <code>"hello"</code> takes 6 bytes: h, e, l, l, o and <code>\\0</code>. <code>strlen</code> counts the characters before the <code>\\0</code>, so you get 5. Functions like <code>strcpy</code> don't check sizes, so copying a 10-character string into an 8-byte buffer stomps on whatever comes next (a <b>buffer overflow</b>). Reach for <code>snprintf</code> or <code>strncpy</code> with explicit sizes instead. And never return a pointer to a local array, because that memory is gone once the function returns.`,
        },
        {
          type: 'figure',
          html: `<div class="diagram grid" data-cols="6">
  <div class="cell">h</div><div class="cell">e</div><div class="cell">l</div><div class="cell">l</div><div class="cell">o</div><div class="cell warn">\\0</div>
</div>`,
          caption: '"hello" in memory: strlen = 5 (the characters before the terminator), sizeof = 6 (the whole array, terminator included).',
        },
        {
          type: 'p',
          html: `<b>malloc and free.</b> <code>malloc(n)</code> hands you a pointer to <code>n</code> bytes of heap memory, or <code>NULL</code> if there isn't any. What's in there starts out as garbage, so use <code>calloc</code> if you need zeros. Every <code>malloc</code> needs exactly one matching <code>free</code>. Forget it and you've got a <b>memory leak</b>. Freeing twice, or using memory after you've freed it, is <b>undefined behavior</b>: anything can happen, including the program looking like it works.`,
        },
        {
          type: 'definitions',
          title: 'Memory-bug vocabulary',
          items: [
            { term: 'Memory leak', html: `Heap memory that got allocated and never freed, after the last pointer to it was lost. The program has no way to free it anymore.` },
            { term: 'Buffer overflow', html: `Writing past the end of an array, which overwrites whatever comes next in memory.` },
            { term: 'Dangling pointer', html: `A pointer to memory that isn't valid anymore: a heap block that's been freed, or a local of a function that has already returned.` },
            { term: 'Undefined behavior', html: `Something the C standard gives no meaning to (use-after-free, double free, out-of-bounds access). The program might crash, print garbage, or look like it works just fine.` },
          ],
        },
        {
          type: 'note',
          title: 'Why sizeof *n instead of sizeof(struct pcb)',
          html: `<code>malloc(sizeof *n)</code> asks for "the size of whatever <code>n</code> points to". It's worked out at compile time (nothing actually gets dereferenced at run time), and it stays correct even if you change the type of <code>n</code> later.`,
        },
        {
          type: 'check',
          question: `Why doesn't "it seems to work" prove that a use-after-free is harmless?`,
          choices: [
            { text: 'Because freed memory is immediately returned to the OS, so the read always crashes eventually.', correct: false, why: `Freed memory usually stays in the process's heap to be reused, and that's exactly why reading it can quietly succeed.` },
            { text: 'Because it is undefined behavior: the freed block still holds old data until malloc reuses it, so the bug shows up only later, when another allocation overwrites it.', correct: true, why: `Right. Undefined behavior can look fine for a long time and then fail with different timing or input.` },
            { text: 'Because the compiler always removes the read.', correct: false, why: `The compiler doesn't reliably catch it or remove it. You need tools like valgrind.` },
          ],
        },
      ],
    },
    {
      id: 'ch03-fnptr',
      number: '3.4',
      title: 'Function pointers (briefly)',
      blocks: [
        {
          type: 'p',
          html: `Functions have addresses too, and you can store one in a variable. Kernels do this all over the place: a file system provides a table of function pointers (<code>open</code>, <code>read</code>, <code>write</code>), and the kernel calls through that table without knowing which file system it's talking to. <code>pthread_create</code> takes a function pointer as well: it's the function the new thread runs.`,
        },
        {
          type: 'code',
          language: 'c',
          code: fnPtrProgram,
          output: `7
12`,
          caption: 'This prints 7 and then 12. The same call, op(3, 4), runs add the first time and mul the second.',
        },
        {
          type: 'note',
          title: 'Reading the declaration',
          html: `Read <code>int (*op)(int, int);</code> from the inside out: <code>op</code> is a pointer (<code>*op</code>) to a function that takes <code>(int, int)</code> and returns <code>int</code>. Those parentheses matter. <code>int *op(int, int);</code> would declare a function returning <code>int *</code> instead.`,
        },
        {
          type: 'check',
          question: `Why does a kernel use a table of function pointers for file systems, instead of a big <code>if</code>/<code>switch</code> on the file-system type?`,
          choices: [
            { text: 'Function pointers are faster than any if statement.', correct: false, why: `Speed isn't the main reason. An indirect call is about as fast as a switch.` },
            { text: 'New file systems can plug in by supplying their own table, and the generic kernel code never has to change.', correct: true, why: `Right. The caller just calls <code>ops-&gt;read(...)</code>, and whichever file system filled in the table is the one that runs. This is how C does "interfaces".` },
            { text: 'C does not have switch statements.', correct: false, why: `C does have switch. The real issue is extensibility.` },
          ],
        },
      ],
    },
    {
      id: 'ch03-gcc-make',
      number: '3.5',
      title: 'Compiling with gcc, and Makefiles',
      blocks: [
        {
          type: 'table',
          headers: ['Command', 'Meaning'],
          rows: [
            ['<code>gcc -Wall -Wextra -g -o prog prog.c</code>', 'Compile <code>prog.c</code> into the executable <code>prog</code>, with warnings on and debug info for gdb.'],
            ['<code>gcc ... -pthread</code>', 'Needed for programs that use pthreads.'],
            ['<code>gcc -c util.c</code>', 'Compile only, producing the object file <code>util.o</code>. Linking happens later.'],
            ['<code>./prog</code>', 'Run the program in the current directory (<code>.</code>).'],
          ],
        },
        {
          type: 'p',
          html: `Compiling happens in stages. The <b>preprocessor</b> deals with <code>#include</code> and <code>#define</code>, the <b>compiler</b> turns C into machine code (object files), and the <b>linker</b> glues the object files and libraries together into one executable. A <b>Makefile</b> writes down how to build everything, and <code>make</code> only rebuilds what changed. One annoying rule: recipe lines have to start with a TAB character, not spaces.`,
        },
        {
          type: 'figure',
          html: `<div class="diagram flow">
  <div class="cell">main.c, util.c<small>source</small></div><div class="arrow">preprocessor →</div>
  <div class="cell">expanded C<small>#include, #define done</small></div><div class="arrow">compiler →</div>
  <div class="cell">main.o, util.o<small>object files</small></div><div class="arrow">linker →</div>
  <div class="cell accent">prog<small>executable (+ libraries)</small></div>
</div>`,
          caption: 'The stages of building a C program.',
        },
        { type: 'code', language: 'make', code: makefile },
        {
          type: 'p',
          html: `Each rule reads "target: what it depends on", and then the command that builds it. When this was tested after <code>touch util.c</code> (which marks <code>util.c</code> as changed), <code>make</code> recompiled only <code>util.o</code> and relinked <code>prog</code>.`,
        },
        {
          type: 'note',
          title: 'How make decides',
          html: `<code>make</code> compares file modification times. A target gets rebuilt if it doesn't exist, or if any of its dependencies is newer than it is. It works recursively: to build <code>prog</code>, it first makes sure <code>main.o</code> and <code>util.o</code> are up to date, and if either one got rebuilt, it's now newer than <code>prog</code>, so <code>prog</code> gets relinked.`,
        },
        {
          type: 'reveal',
          prompt: `With the Makefile above, what gets rebuilt if you edit <code>util.h</code>?`,
          answer: `<code>main.o</code> and <code>util.o</code> both list <code>util.h</code> as a dependency, so both get recompiled (<code>-c main.c</code> and <code>-c util.c</code>), and then <code>prog</code> gets relinked.`,
        },
        {
          type: 'check',
          question: `Why compile into separate <code>.o</code> files and link at the end, instead of just running <code>gcc main.c util.c</code> every time?`,
          choices: [
            { text: 'Because gcc cannot compile two files at once.', correct: false, why: `It can. The point is to skip work you don't need to do.` },
            { text: 'So that after a change only the affected files are recompiled; linking the unchanged object files is cheap.', correct: true, why: `Right. That's exactly what make takes advantage of.` },
            { text: 'Because object files run faster than executables.', correct: false, why: `You can't run object files at all. They have to be linked first.` },
          ],
        },
      ],
    },
    {
      id: 'ch03-shell',
      number: '3.6',
      title: 'The shell, command line and man pages',
      blocks: [
        {
          type: 'table',
          headers: ['Command', 'What it does'],
          rows: [
            ['<code>pwd</code>', 'print the current directory'],
            ['<code>ls -l</code>', 'list files (long form)'],
            ['<code>cd dir</code>', 'change directory (<code>..</code> = parent, <code>~</code> = home)'],
            ['<code>mkdir d</code> / <code>rm f</code>', 'make a directory / remove a file'],
            ['<code>cp a b</code> / <code>mv a b</code>', 'copy / move or rename'],
            ['<code>cat f</code>', 'print file f'],
            ['<code>less f</code>', 'scroll through f (press <kbd>q</kbd> to quit)'],
            ['<code>grep word f</code>', 'lines of f that contain word'],
            ['<code>ps</code>, <code>top</code>', 'list processes'],
            ['<code>kill PID</code>', 'send a signal to a process'],
            ['<code>cmd &gt; f</code>', 'send output to file f'],
            ['<code>cmd &lt; f</code>', 'take input from file f'],
            ['<code>cmd1 | cmd2</code>', 'pipe: output of cmd1 becomes input of cmd2'],
            ['<code>cmd &amp;</code>', 'run in the background'],
          ],
        },
        {
          type: 'note',
          title: 'The shell is just a program',
          html: `Every one of these features is built out of system calls you're going to study. Running a command is <code>fork</code> + <code>exec</code> + <code>wait</code>; <code>&gt;</code> and <code>&lt;</code> are <code>open</code> plus redirecting a file descriptor; <code>|</code> is the <code>pipe</code> system call; <code>&amp;</code> just means the shell doesn't wait for the child; and <code>kill</code> sends a signal.`,
        },
        {
          type: 'p',
          html: `<b>Man pages</b> are the official manual. <code>man 2 fork</code> gives you section 2 (system calls), <code>man 3 printf</code> gives you section 3 (library functions), and <code>man 1 ls</code> covers commands. Read the SYNOPSIS (which headers to include), RETURN VALUE and ERRORS sections.`,
        },
        {
          type: 'table',
          caption: `Man page sections you'll use`,
          headers: ['Section', 'Contents', 'Example'],
          rows: [
            ['1', 'Commands', '<code>man 1 ls</code>'],
            ['2', 'System calls', '<code>man 2 fork</code>'],
            ['3', 'Library functions', '<code>man 3 printf</code>'],
          ],
        },
        {
          type: 'check',
          question: `You want to find out what <code>write</code> returns on an error and which header to include. Which command should you use?`,
          choices: [
            { text: '<code>man 1 write</code>', correct: false, why: `Section 1 is commands. There's a <code>write</code> command for messaging other users, and that's not what you're after.` },
            { text: '<code>man 2 write</code>', correct: true, why: `Right. <code>write</code> is a system call, so it's in section 2. Read SYNOPSIS, RETURN VALUE and ERRORS.` },
            { text: '<code>man 3 write</code>', correct: false, why: `Section 3 is library functions like <code>printf</code>, and <code>write</code> is a system call.` },
          ],
        },
      ],
    },
    {
      id: 'ch03-debugging',
      number: '3.7',
      title: 'Debugging with gdb and valgrind',
      blocks: [
        {
          type: 'heading',
          text: 'Finding a crash with gdb',
        },
        { type: 'code', language: 'c', code: crashProgram, caption: 'crash.c' },
        {
          type: 'example',
          title: 'Worked example 3.2: finding a crash with gdb',
          steps: [
            `Compile with <code>-g</code> so gdb can map machine addresses back to source lines and variable names.`,
            `Run it under gdb: <code>gdb ./crash</code>, then type <code>run</code>. The program gets SIGSEGV and gdb stops right at the line that faulted.`,
            `Once it's crashed, type <code>bt</code> (backtrace) to see the chain of calls, and <code>print</code> to look at variables (the real output, trimmed, is below).`,
            `Reading it: the crash is at line 4 inside <code>sum</code>. <code>arr=0x0</code> means <code>arr</code> is NULL. The backtrace shows <code>main</code> (line 9) is the one that passed it in.`,
            `The fix: allocate <code>data</code> before you use it.`,
          ],
        },
        { type: 'code', language: 'text', code: crashGdb, caption: 'gdb session output (real, trimmed)' },
        {
          type: 'p',
          html: `A few other gdb commands you'll want: <code>break file.c:12</code> (stop at line 12), <code>next</code> (run one line), <code>step</code> (step into a function), <code>continue</code>, <code>info threads</code> and <code>thread 2</code>.`,
        },
        {
          type: 'table',
          caption: 'gdb commands',
          headers: ['Command', 'What it does'],
          rows: [
            ['<code>run</code>', 'start the program (add arguments after it)'],
            ['<code>bt</code>', 'backtrace: the stack of function calls at the current point'],
            ['<code>print expr</code>', 'show the value of a variable or expression'],
            ['<code>break file.c:12</code>', 'stop when line 12 is reached'],
            ['<code>next</code>', 'run one line (stepping over calls)'],
            ['<code>step</code>', 'run one line, stepping into a called function'],
            ['<code>continue</code>', 'keep running until the next breakpoint or crash'],
            ['<code>info threads</code> / <code>thread 2</code>', 'list threads / switch to thread 2'],
          ],
        },
        { type: 'heading', text: 'Finding a leak with valgrind' },
        { type: 'code', language: 'c', code: leakProgram, caption: 'leak.c' },
        {
          type: 'code',
          language: 'bash',
          code: 'valgrind --leak-check=full ./leak',
          output: leakOutput,
          caption: 'Real output, trimmed.',
        },
        {
          type: 'example',
          title: 'Worked example 3.3: reading the valgrind report',
          steps: [
            `Line 4 allocates 8 bytes, and <code>buf</code> points to them. Copying <code>"1234567"</code> (7 chars + <code>'\\0'</code> = 8 bytes) fits exactly.`,
            `Line 6 points <code>buf</code> at a new 16-byte block. That overwrites the only pointer to the 8-byte block, so that block can never be freed.`,
            `<code>free(buf)</code> only frees the 16-byte block.`,
            `Valgrind reports "8 bytes in 1 blocks are definitely lost" and names the exact line (<code>leak.c:4</code>) where the lost block was allocated.`,
            `The fix: call <code>free(buf)</code> before you reassign <code>buf</code>.`,
          ],
          conclusion: `Valgrind also catches invalid reads and writes (like running past the end of an array) and the use of uninitialized values.`,
        },
        {
          type: 'note',
          title: 'gdb vs valgrind',
          html: `gdb shows you <em>where</em> the program is when something visible happens (a crash, a breakpoint). Valgrind runs your program on a simulated CPU and checks every single memory access, so it finds bugs that never crash at all, or that crash much later: leaks, uninitialized reads, small overruns, use-after-free.`,
        },
        {
          type: 'mistakes',
          title: 'Common C mistakes in OS projects',
          items: [
            `Forgetting the <code>'\\0'</code>: allocating <code>strlen(s)</code> bytes when you need <code>strlen(s)+1</code>.`,
            `Writing <code>=</code> when you meant <code>==</code> in an <code>if</code>. With <code>-Wall</code>, gcc will warn you about it.`,
            `Returning the address of a local variable, which is gone as soon as the function returns.`,
            `Passing the same variable's address to several threads in a loop (Chapter 5). Every thread ends up seeing the loop variable's latest value.`,
            `Not checking return values (<code>malloc</code> → NULL, <code>fork</code> → −1, <code>open</code> → −1).`,
            `Mixing up <code>sizeof(pointer)</code> (8) with the size of the array it points to.`,
          ],
        },
        {
          type: 'check',
          question: `A program reads one element past the end of a heap array, but it never crashes. Which tool is most likely to report it?`,
          choices: [
            { text: 'gdb, because it stops on every memory access.', correct: false, why: `gdb only stops at breakpoints, signals and crashes, and a silent bad read doesn't trigger any of those.` },
            { text: 'valgrind, because it checks every memory access and reports an invalid read.', correct: true, why: `Right. Valgrind catches invalid reads and writes even when nothing crashes.` },
            { text: 'gcc -Wall, because it checks array bounds at run time.', correct: false, why: `-Wall gives you compile-time warnings, and C doesn't do any run-time bounds checks.` },
          ],
        },
      ],
    },
  ],
  checkYourself: [
    { q: `What's the difference between <code>p</code>, <code>*p</code> and <code>&amp;p</code> when <code>p</code> is an <code>int *</code>?`, a: '<code>p</code> is the address stored in p. <code>*p</code> is the int at that address. <code>&amp;p</code> is the address of the pointer variable itself (an <code>int **</code>).' },
    { q: 'Why does <code>q++</code> on an <code>int *</code> add 4 to the address?', a: `Pointer arithmetic counts in elements, and an int is 4 bytes.` },
    { q: `What's a memory leak, and which tool finds it?`, a: `A leak is heap memory that got allocated and never freed, after the last pointer to it was lost. Valgrind finds it.` },
    { q: 'Which man page section covers system calls?', a: 'Section 2.' },
  ],
  quiz: [
    {
      id: 'ch03-q1',
      question: `Given <code>int a[5]; int *p = a;</code> on 64-bit Linux, what are <code>sizeof(a)</code> and <code>sizeof(p)</code>?`,
      choices: [
        { text: '20 and 8', correct: true, why: `Right. a is a real array of 5 ints (5 × 4 = 20 bytes), and p is a pointer, which is always 8 bytes.` },
        { text: '8 and 8', correct: false, why: `That treats the array like a pointer. sizeof on an array name gives you the whole array's size, because arrays aren't pointers.` },
        { text: '20 and 20', correct: false, why: `sizeof(p) is the size of the pointer itself, not of the thing it points to.` },
        { text: '5 and 8', correct: false, why: `sizeof counts bytes, not elements.` },
      ],
    },
    {
      id: 'ch03-q2',
      question: `<code>int a[] = {2, 4, 6, 8}; int *p = &amp;a[2];</code> What's <code>p[-1] + *(p + 1)</code>?`,
      choices: [
        { text: '10', correct: false, why: `That would be a[1] + a[2] = 4 + 6. But *(p+1) is a[3].` },
        { text: '14', correct: false, why: `That's a[2] + a[3] = 6 + 8, but p[-1] is a[1], not a[2].` },
        { text: '12', correct: true, why: `Right. p points at a[2], so p[-1] = a[1] = 4 and *(p+1) = a[3] = 8, and 4 + 8 = 12.` },
        { text: 'Undefined, because negative indexes are illegal', correct: false, why: `p[-1] means *(p - 1), which is a[1]. That's still inside the array, so it's completely legal.` },
      ],
    },
    {
      id: 'ch03-q3',
      question: `What does <code>char s[] = "abc"; printf("%zu %zu", strlen(s), sizeof(s));</code> print?`,
      choices: [
        { text: '3 3', correct: false, why: `sizeof counts the null terminator that's stored in the array.` },
        { text: '4 4', correct: false, why: `strlen stops before the '\\0', so it gives you 3.` },
        { text: '3 8', correct: false, why: `s is an array, not a pointer, so sizeof gives the array's size, not 8.` },
        { text: '3 4', correct: true, why: `Right. strlen counts the 3 characters before '\\0', and the array holds 4 bytes counting the terminator.` },
      ],
    },
    {
      id: 'ch03-q4',
      question: `Why does a function that swaps its two <code>int</code> parameters (not pointers) do nothing to the caller's variables?`,
      choices: [
        { text: 'C passes arguments by value: the function swaps its own copies, which vanish when it returns.', correct: true, why: `Right. If you want to change the caller's variables, the function has to get their addresses.` },
        { text: 'Because ints are stored in registers that cannot be swapped.', correct: false, why: `Registers have nothing to do with it. The problem is that the parameters are copies.` },
        { text: 'Because the compiler optimizes the swap away.', correct: false, why: `Even with no optimization at all, the swap only changes the copies.` },
        { text: 'Because the function must return the swapped values with return.', correct: false, why: `A function can only return one value. The standard fix is to pass pointers.` },
      ],
    },
    {
      id: 'ch03-q5',
      question: `<code>char *d = malloc(strlen(s)); strcpy(d, s);</code> What goes wrong?`,
      choices: [
        { text: 'Nothing, strlen includes the terminator.', correct: false, why: `strlen counts the characters before the '\\0'. It doesn't count the terminator.` },
        { text: 'The buffer is one byte too small, so strcpy writes the \'\\0\' past the end (a heap overflow).', correct: true, why: `Right. The fix is malloc(strlen(s) + 1), plus a NULL check.` },
        { text: 'strcpy allocates its own memory, so d leaks.', correct: false, why: `strcpy doesn't allocate anything. It copies into whatever buffer you give it.` },
        { text: 'malloc returns stack memory, which disappears.', correct: false, why: `malloc gives you heap memory, and that lasts until you free it.` },
      ],
    },
    {
      id: 'ch03-q6',
      question: `With the Makefile from Section 3.5, you run <code>touch util.c</code> and then <code>make</code>. Which commands run?`,
      choices: [
        { text: 'All three: compile main.c, compile util.c, link prog', correct: false, why: `main.o only depends on main.c and util.h, and neither of those changed.` },
        { text: 'Only compile util.c', correct: false, why: `Once util.o is rebuilt, it's newer than prog, so prog has to be relinked too.` },
        { text: 'Compile util.c, then link prog', correct: true, why: `Right. That matches the tested result: make recompiled only util.o and relinked prog.` },
        { text: 'Nothing, because touch does not change the contents', correct: false, why: `make looks at modification times, not contents, and touch updates the time.` },
      ],
    },
    {
      id: 'ch03-q7',
      question: `What does <code>int (*f)(int);</code> declare?`,
      choices: [
        { text: 'A function f returning a pointer to int', correct: false, why: `That would be <code>int *f(int);</code> The parentheses around *f change the meaning.` },
        { text: 'A pointer to an int called f', correct: false, why: `The (int) after it tells you f points to something that takes an int argument, so it's a function.` },
        { text: 'An array of functions', correct: false, why: `There are no brackets, so there's no array here.` },
        { text: 'A pointer f to a function that takes an int and returns an int', correct: true, why: `Right. You can assign any function with that signature to f and call it as f(5).` },
      ],
    },
    {
      id: 'ch03-q8',
      question: `A program crashes with "Segmentation fault". In gdb, <code>bt</code> shows <code>#0 parse (line=0x0) at p.c:17</code>. What's the most likely cause?`,
      choices: [
        { text: 'parse was called with a NULL pointer and dereferenced it at line 17.', correct: true, why: `Right. line=0x0 means the argument is NULL, and frame #1 of the backtrace would tell you which caller passed it.` },
        { text: 'A memory leak in parse.', correct: false, why: `Leaks don't crash programs; they just waste memory. Valgrind is what reports them.` },
        { text: 'The program was compiled without -g.', correct: false, why: `Without -g, gdb couldn't show the file, the line or the argument names at all.` },
        { text: 'The stack ran out of space at line 0.', correct: false, why: `0x0 is the value of the line pointer, not a line number.` },
      ],
    },
    {
      id: 'ch03-q9',
      question: `Why is it wrong to return <code>arr</code> from a function where <code>int arr[10];</code> is a local?`,
      choices: [
        { text: 'Arrays cannot be returned in C, so it will not compile.', correct: false, why: `It does compile (the array decays to a pointer), usually with a warning, and that's what makes the bug dangerous.` },
        { text: 'It returns a copy of the array that is too large for the stack.', correct: false, why: `Nothing gets copied. Only the address is returned.` },
        { text: 'The array lives in the function\'s stack frame, which is destroyed on return, so the caller gets a dangling pointer.', correct: true, why: `Right. gcc warns "function returns address of local variable". Use malloc (and free it in the caller) or a caller-owned array.` },
        { text: 'It leaks memory because the array is never freed.', correct: false, why: `Stack memory gets reclaimed automatically. The problem is a dangling pointer, not a leak.` },
      ],
    },
    {
      id: 'ch03-q10',
      question: `<code>struct pt { int x, y; }; struct pt a = {3, 4}; struct pt *p = &amp;a; struct pt b = *p; p-&gt;y = 0;</code> What's <code>b.y</code>?`,
      choices: [
        { text: '0', correct: false, why: `b is a separate copy of the struct, made before the change, so p-&gt;y only changes a.` },
        { text: '4', correct: true, why: `Right. Struct assignment copies every field, so b is independent of a. Changing a.y through p doesn't touch b.` },
        { text: '3', correct: false, why: `That's b.x.` },
        { text: 'Undefined', correct: false, why: `The copy fully initialized b, so b.y is well defined.` },
      ],
    },
    {
      id: 'ch03-q11',
      question: `Which compilation stage turns <code>#include &lt;stdio.h&gt;</code> into the text of that header?`,
      choices: [
        { text: 'The linker', correct: false, why: `The linker glues object files and libraries together, and by then #include is long gone.` },
        { text: 'The preprocessor', correct: true, why: `Right. The preprocessor handles #include and #define before the compiler ever sees the code.` },
        { text: 'The compiler proper', correct: false, why: `The compiler translates the already-preprocessed C into machine code.` },
        { text: 'make', correct: false, why: `make only decides which commands to run. It doesn't process C source.` },
      ],
    },
  ],
  practice: [
    {
      id: 'ch03-p1',
      level: 'Easy',
      prompt: `What does this print?`,
      code: String.raw`#include <stdio.h>
int main(void) {
    int a[] = {5, 10, 15, 20};
    int *p = a + 1;
    printf("%d %d %d\n", *p, *(p + 2), p[-1]);
    *p += 1;
    p++;
    printf("%d %d\n", a[1], *p);
    return 0;
}`,
      answer: `Output (checked by compiling it):<br><code>10 20 5</code><br><code>11 15</code><br><br><code>p = a+1</code> points at <code>a[1]</code> = 10. <code>*(p+2)</code> = <code>a[3]</code> = 20, and <code>p[-1]</code> = <code>a[0]</code> = 5. Then <code>*p += 1</code> bumps <code>a[1]</code> up to 11, and <code>p++</code> moves <code>p</code> over to <code>a[2]</code> = 15.`,
    },
    {
      id: 'ch03-p2',
      level: 'Easy',
      prompt: `What does this print, and why doesn't the first swap work?`,
      code: String.raw`#include <stdio.h>
void swap_bad(int a, int b) { int t = a; a = b; b = t; }
void swap_good(int *a, int *b) { int t = *a; *a = *b; *b = t; }
int main(void) {
    int x = 1, y = 2;
    swap_bad(x, y);   printf("%d %d\n", x, y);
    swap_good(&x, &y); printf("%d %d\n", x, y);
    return 0;
}`,
      answer: `Output: <code>1 2</code> and then <code>2 1</code>. C passes arguments by value, so <code>swap_bad</code> swaps its own copies, and those disappear when it returns. <code>swap_good</code> gets the addresses of <code>x</code> and <code>y</code>, so it swaps the actual boxes.`,
    },
    {
      id: 'ch03-p3',
      level: 'Medium',
      prompt: `What does this print? (Hint: what's the <code>sizeof</code> of a <code>char</code> array initialized from a string?)`,
      code: String.raw`#include <stdio.h>
int main(void) {
    char s[] = "kernel";
    char *t = s;
    t += 2;
    *t = 'R';
    printf("%s %s %c %zu\n", s, t, *(s + 5), sizeof(s));
    return 0;
}`,
      answer: `Output: <code>keRnel Rnel l 7</code>.<br><code>t = s+2</code> points at the <code>'r'</code>, which gets replaced with <code>'R'</code>. Printing <code>s</code> gives "keRnel", and printing <code>t</code> gives the string starting at <code>t</code>, which is "Rnel". <code>*(s+5)</code> is <code>s[5]</code> = <code>'l'</code>. <code>sizeof(s)</code> = 6 letters + <code>'\\0'</code> = 7, because <code>s</code> is an array, not a pointer.`,
    },
    {
      id: 'ch03-p4',
      level: 'Medium',
      prompt: `What does this print?`,
      code: String.raw`#include <stdio.h>
struct pt { int x, y; };
int main(void) {
    struct pt a = {1, 2};
    struct pt *p = &a;
    struct pt b = a;      /* copies the whole struct */
    p->x = 9;
    b.y = 7;
    printf("%d %d %d %d\n", a.x, a.y, b.x, b.y);
    return 0;
}`,
      answer: `Output: <code>9 2 1 7</code>. <code>b = a</code> copies the struct, so <code>b</code> has nothing to do with <code>a</code> after that. <code>p-&gt;x = 9</code> only changes <code>a.x</code>, and <code>b.y = 7</code> only changes <code>b</code>.`,
    },
    {
      id: 'ch03-p5',
      level: 'Medium',
      prompt: `Find the bug:`,
      code: `char *copy(const char *s) { char *d = malloc(strlen(s)); strcpy(d, s); return d; }`,
      answer: `It allocates one byte too few. There's no room for the <code>'\\0'</code>, so <code>strcpy</code> writes past the end (a heap overflow; valgrind reports an "Invalid write of size 1"). Fix: <code>malloc(strlen(s) + 1)</code>. And check for NULL while you're at it.`,
      answerCode: `char *copy(const char *s) {
    char *d = malloc(strlen(s) + 1);
    if (d == NULL) return NULL;
    strcpy(d, s);
    return d;
}`,
    },
    {
      id: 'ch03-p6',
      level: 'Medium',
      prompt: `Find the bug:`,
      code: `int *make(void) { int arr[10]; for (int i=0;i<10;i++) arr[i]=i; return arr; }`,
      answer: `It returns the address of a local (stack) array that gets destroyed when <code>make</code> returns, so the caller ends up with a dangling pointer (gcc warns: "function returns address of local variable"). Fix: <code>int *arr = malloc(10 * sizeof *arr);</code> and have the caller free it, or pass in an array the caller owns.`,
      answerCode: `int *make(void) {
    int *arr = malloc(10 * sizeof *arr);
    if (arr == NULL) return NULL;
    for (int i = 0; i < 10; i++) arr[i] = i;
    return arr;   /* caller must free(arr) */
}`,
    },
    {
      id: 'ch03-p7',
      level: 'Medium',
      prompt: `With the Makefile from Section 3.5, which commands run if you edit only <code>main.c</code> and type <code>make</code>?`,
      answer: `<code>main.o</code> depends on <code>main.c</code>, so <code>gcc -Wall -Wextra -g -c main.c</code> runs. Then <code>prog</code> depends on <code>main.o</code>, which is newer now, so the link command <code>gcc -Wall -Wextra -g -o prog main.o util.o</code> runs. <code>util.o</code> is already up to date, so it doesn't get rebuilt.`,
    },
    {
      id: 'ch03-p8',
      level: 'Exam',
      prompt: `A program crashes with "Segmentation fault" and nothing else. Walk through the exact steps you'd take with gdb to find the cause, and name one thing valgrind can find that gdb usually won't.`,
      answer: `<ol><li>Recompile with <code>-g</code> (and <code>-O0</code>).</li><li>Run <code>gdb ./prog</code>, then <code>run</code> with the same arguments and input.</li><li>Once you hit the SIGSEGV, <code>bt</code> shows you the function and line of the crash plus the chain of callers.</li><li>Use <code>print</code> on the pointers and indices involved (say, a NULL pointer or an index past the end). Use <code>frame N</code> to look at the callers.</li><li>If you need to, set a <code>break</code> earlier and <code>next</code> your way through the code.</li></ol>Valgrind finds problems that don't crash right away: memory leaks, reads of uninitialized memory, small buffer overruns on the heap, and use-after-free.`,
    },
  ],
};
