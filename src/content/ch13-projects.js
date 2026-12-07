// Chapter 13 — Projects: build a simple shell, and more
export default {
  id: 'ch13',
  number: 13,
  slug: 'projects-shell',
  title: 'Projects: build a simple shell, and more',
  unit: 'Projects',
  summary: 'Build tsh, a tiny shell, in tested stages: parsing, fork/exec/wait, the cd and exit built-ins, I/O redirection with dup2, and a two-command pipe; plus technical tips for other common OS assignments.',
  bigIdea: `The most common first OS project is writing a <b>shell</b>: the program that prints a prompt, reads a command, and runs it. It ties together <code>fork</code>, <code>exec</code> and <code>wait</code>, C strings and pointers, and file descriptors. <b>A shell is just a loop around fork/exec/wait.</b> This chapter builds one in stages, each one tested. The finished <code>tsh</code> ("tiny shell") is about 85 lines.`,
  objectives: [
    'Parse a command line into a NULL-terminated argv array with getline and strtok.',
    'Run external commands with fork, execvp and waitpid, and handle exec failure and exit statuses correctly.',
    'Explain why cd and exit must be built-ins, and implement them.',
    'Implement < and > redirection with open and dup2 in the child, and connect two commands with pipe.',
    'Diagnose classic shell bugs: missing exit after execvp, unclosed pipe ends, zombies and stdout buffering.',
  ],
  sections: [
    {
      id: 'ch13-concepts',
      number: '13.0',
      title: 'Concepts you need',
      blocks: [
        {
          type: 'definitions',
          title: 'Concepts you need',
          items: [
            { term: 'File descriptor (fd)', html: 'A small integer that indexes the process\'s <b>open-file table</b>. Every process starts with <b>0 = standard input</b>, <b>1 = standard output</b> and <b>2 = standard error</b>. <code>fork</code> copies the table, and <code>exec</code> <i>keeps</i> it, which is how redirection survives exec.' },
            { term: 'dup2(oldfd, newfd)', html: 'Make <code>newfd</code> refer to the same open file as <code>oldfd</code> (closing whatever newfd referred to before). <code>dup2(fd, 1)</code> sends standard output to the file.' },
            { term: 'Built-in command', html: 'A command the shell must run <i>itself</i>, because it changes the shell\'s own state. <code>cd</code> must call <code>chdir</code> in the shell process. If a child ran it, only the child\'s directory would change, and the child would then exit. <code>exit</code> is the same.' },
            { term: 'execvp(file, argv)', html: 'The "v" means the arguments come as an array (a vector), which must end with <b>NULL</b>. The "p" means it searches the <code>PATH</code> for the program. On success it never returns: the process\'s code is replaced by the new program.' },
          ],
        },
        {
          type: 'figure',
          html: `<div class="diagram flow">
<div class="diagram stack"><div class="cell muted">before dup2(fd, 1)</div><div class="cell">0 → terminal</div><div class="cell">1 → terminal</div><div class="cell">2 → terminal</div><div class="cell accent">3 → out.txt</div></div>
<div class="arrow">dup2(3, 1); close(3) →</div>
<div class="diagram stack"><div class="cell muted">after</div><div class="cell">0 → terminal</div><div class="cell good">1 → out.txt</div><div class="cell">2 → terminal</div><div class="cell muted">3 (closed)</div></div>
</div>`,
          caption: 'Redirection in the child: open returns fd 3, dup2 copies it onto fd 1, and the extra fd is closed. Any program exec\'d afterwards writes to fd 1 as usual, and it lands in out.txt without the program knowing.',
        },
        {
          type: 'check',
          question: 'Why does redirection set up before <code>execvp</code> still apply to the new program?',
          choices: [
            { text: 'exec replaces the code and data of the process but keeps its open-file table, so fd 1 still refers to the file.', correct: true, why: 'Correct. The new program simply writes to fd 1, unaware that it was redirected.' },
            { text: 'execvp reads the "&gt;" symbol from argv and redirects by itself.', correct: false, why: 'execvp knows nothing about shell syntax. The shell must remove "&gt;" and the file name from argv before calling it.' },
            { text: 'The kernel copies the parent shell\'s redirections into every new program.', correct: false, why: 'The parent\'s table is never redirected at all. The child changed its own copy after fork.' },
          ],
        },
      ],
    },
    {
      id: 'ch13-stage1',
      number: '13.1',
      title: 'Stage 1 — read and parse (no processes yet)',
      blocks: [
        {
          type: 'p',
          html: `First make sure you can split a line into words. <code>getline</code> reads a whole line (growing its buffer as needed). <code>strtok</code> splits on the given delimiters by writing <code>'\\0'</code> into the line, so the words point into the original buffer.`,
        },
        {
          type: 'code',
          language: 'c',
          caption: 'stage1.c',
          code: `/* Stage 1: read lines, split into words, print them. No fork yet. */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int main(void) {
    char *line = NULL;
    size_t cap = 0;
    while (getline(&line, &cap, stdin) != -1) {
        int n = 0;
        for (char *w = strtok(line, " \\t\\n"); w; w = strtok(NULL, " \\t\\n"))
            printf("word[%d] = '%s'\\n", n++, w);
    }
    free(line);
    return 0;
}`,
        },
        {
          type: 'code',
          language: 'bash',
          code: `$ echo "ls -l  /tmp" | ./stage1`,
          output: `word[0] = 'ls'
word[1] = '-l'
word[2] = '/tmp'`,
        },
        {
          type: 'p',
          html: `Notice that the double space did not create an empty word: <code>strtok</code> treats a run of delimiters as one separator. The trailing <code>\\n</code> is in the delimiter set too, so the last word does not end with a newline.`,
        },
        {
          type: 'note',
          title: 'How strtok works on the buffer',
          html: `For the line <code>"ls -l  /tmp\\n"</code>, strtok overwrites the first delimiter after each word with <code>'\\0'</code> and returns a pointer to the word's first character. No copies are made: <code>word[0]</code>, <code>word[1]</code> and <code>word[2]</code> all point into <code>line</code>. That is why those pointers become invalid as soon as <code>getline</code> reads the next line into the same buffer. Passing <code>NULL</code> as the first argument tells strtok to continue from where it stopped last time.`,
        },
      ],
    },
    {
      id: 'ch13-stage2',
      number: '13.2',
      title: 'Stage 2 — run external commands',
      blocks: [
        {
          type: 'p',
          html: `Put the parser into a function that fills an <code>argv</code> array ending in NULL. Then, for each line, <code>fork</code>. The child calls <code>execvp</code>, and the parent calls <code>waitpid</code>. If <code>execvp</code> returns at all, it failed, so the child must print an error and <code>exit</code>. Otherwise you would have <i>two shells</i> reading your input.`,
        },
        {
          type: 'code',
          language: 'c',
          caption: 'parse(): split a line into a NULL-terminated argv',
          code: `/* Split line into words in place. Returns number of words. */
int parse(char *line, char **argv) {
    int argc = 0;
    char *tok = strtok(line, " \\t\\n");
    while (tok != NULL && argc < MAXARGS - 1) {
        argv[argc++] = tok;
        tok = strtok(NULL, " \\t\\n");
    }
    argv[argc] = NULL;               /* execvp needs a NULL-terminated list */
    return argc;
}`,
        },
        {
          type: 'note',
          title: 'Why MAXARGS - 1',
          html: `The loop stops one slot early so that there is always room for the terminating <code>NULL</code>. With <code>char *argv[MAXARGS]</code>, at most <code>MAXARGS - 1</code> words are stored and <code>argv[argc] = NULL</code> never writes past the array.`,
        },
        {
          type: 'figure',
          html: `<div class="diagram flow"><div class="cell">shell: fork()</div><div class="arrow">child →</div><div class="cell accent">execvp(argv[0], argv)</div><div class="arrow">returns only on failure →</div><div class="cell bad">print error; exit(127)</div></div>
<div class="diagram flow"><div class="cell">shell: fork()</div><div class="arrow">parent →</div><div class="cell good">waitpid(pid, &amp;status, 0)</div><div class="arrow">→</div><div class="cell">next prompt</div></div>`,
          caption: 'One command: the child becomes the program (or exits on failure); the parent waits, then loops back to read the next line.',
        },
        {
          type: 'reveal',
          prompt: 'What exactly goes wrong if the child forgets to call <code>exit</code> after a failed <code>execvp</code>?',
          answer: 'The child is still running the shell\'s code. It falls through to the rest of the loop and goes back to reading commands, so there are now two shell processes sharing the same input. The original parent is still blocked in waitpid for that child, so every command typed is now read and run by the child shell instead. Each further failed command adds another shell, and you need several exits to get out.',
        },
        {
          type: 'check',
          question: 'In tsh the child exits with status 127 when execvp fails. Why does the child exit instead of returning to the loop?',
          choices: [
            { text: 'A returning execvp means the program could not be run; the child is still a copy of the shell, and continuing would create a second shell reading input.', correct: true, why: 'Correct. 127 is also the conventional "command not found" status, which the parent then reports.' },
            { text: 'Because execvp already freed the child\'s memory.', correct: false, why: 'A failed execvp leaves the process completely intact; that is exactly why the child must exit explicitly.' },
            { text: 'So the parent\'s waitpid does not block forever.', correct: false, why: 'That is a side effect, but the essential problem is the duplicated shell reading the user\'s input.' },
          ],
        },
      ],
    },
    {
      id: 'ch13-stage3',
      number: '13.3',
      title: 'Stage 3 — built-ins: cd and exit',
      blocks: [
        {
          type: 'p',
          html: `Check for built-ins <i>before</i> forking. If <code>cd</code> has no argument, go to <code>$HOME</code>, as real shells do.`,
        },
        {
          type: 'code',
          language: 'c',
          code: `        /* ---- built-ins: must run INSIDE the shell process ---- */
        if (strcmp(argv[0], "exit") == 0) break;
        if (strcmp(argv[0], "cd") == 0) {
            const char *dir = argc > 1 ? argv[1] : getenv("HOME");
            if (chdir(dir) != 0) perror("cd");
            continue;
        }`,
        },
        {
          type: 'note',
          title: 'Why the current directory is per-process',
          html: `The current working directory is part of each process's state in the kernel, just like its open-file table. A child inherits a copy of it at fork, but changing the copy has no effect on the parent. So if the shell forked and ran <code>cd</code> in the child, the child's directory would change and then the child would exit, leaving the shell exactly where it was. <code>break</code> for <code>exit</code> leaves the loop so the shell can free its buffer and return normally.`,
        },
        {
          type: 'check',
          question: 'A student implements <code>cd</code> by forking and calling <code>chdir</code> in the child. What does the user see after <code>cd /tmp</code> followed by <code>pwd</code>?',
          choices: [
            { text: 'The old directory: only the short-lived child changed directory.', correct: true, why: 'Correct. The shell\'s own directory never changed, and pwd (run by a new child of the shell) inherits the shell\'s directory.' },
            { text: '/tmp, because the child\'s change is copied back to the parent when it exits.', correct: false, why: 'Nothing flows back from child to parent except the exit status collected by waitpid.' },
            { text: 'An error, because chdir is not allowed in a child process.', correct: false, why: 'chdir works fine in a child; it just changes the wrong process.' },
          ],
        },
      ],
    },
    {
      id: 'ch13-stage4',
      number: '13.4',
      title: 'Stage 4 — I/O redirection',
      blocks: [
        {
          type: 'p',
          html: `For <code>cmd &gt; file</code>: in the <b>child</b> (after fork, before exec), open the file, <code>dup2</code> it onto fd 1, close the extra fd, and remove "&gt;" and the file name from argv. <code>&lt;</code> is the same idea with fd 0 and <code>O_RDONLY</code>. Doing this in the child means the shell's own stdout is never redirected.`,
        },
        {
          type: 'code',
          language: 'c',
          caption: 'redirect(): handle "< file" and "> file" in the child',
          code: `/* Find "< file" and "> file", open them, and remove them from argv.
   Runs in the CHILD, so the shell's own stdin/stdout are untouched. */
int redirect(char **argv) {
    int j = 0;
    for (int i = 0; argv[i] != NULL; i++) {
        if ((strcmp(argv[i], "<") == 0 || strcmp(argv[i], ">") == 0)) {
            if (argv[i + 1] == NULL) {
                fprintf(stderr, "tsh: missing file name\\n");
                return -1;
            }
            int in = argv[i][0] == '<';
            int fd = in ? open(argv[i + 1], O_RDONLY)
                        : open(argv[i + 1], O_WRONLY | O_CREAT | O_TRUNC, 0644);
            if (fd < 0) { perror(argv[i + 1]); return -1; }
            dup2(fd, in ? STDIN_FILENO : STDOUT_FILENO); /* fd 0 or 1 now = file */
            close(fd);
            i++;                     /* skip the file name too */
        } else {
            argv[j++] = argv[i];     /* keep ordinary words */
        }
    }
    argv[j] = NULL;
    return 0;
}`,
        },
        {
          type: 'example',
          title: 'Tracing redirect() on "wc -w < out.txt"',
          intro: 'argv starts as ["wc", "-w", "&lt;", "out.txt", NULL]. i reads the array, j writes the compacted array in place.',
          steps: [
            'i = 0: "wc" is an ordinary word, so argv[0] = "wc", j = 1.',
            'i = 1: "-w" is ordinary, so argv[1] = "-w", j = 2.',
            'i = 2: "&lt;" matches. argv[3] = "out.txt" exists. in = 1, so <code>open("out.txt", O_RDONLY)</code> returns, say, fd 3.',
            '<code>dup2(3, STDIN_FILENO)</code> makes fd 0 refer to out.txt; <code>close(3)</code> removes the extra descriptor. i++ skips "out.txt" (i becomes 3, then the loop\'s i++ makes it 4).',
            'i = 4: argv[4] is NULL, so the loop ends. <code>argv[2] = NULL</code>, leaving ["wc", "-w", NULL].',
            'The child then calls <code>execvp("wc", argv)</code>; wc reads its standard input, which is now out.txt.',
          ],
          conclusion: 'The flags matter: <code>O_WRONLY | O_CREAT | O_TRUNC</code> with mode 0644 creates the output file if needed (rw-r--r--) and empties it if it exists, which is what <code>&gt;</code> means in a real shell.',
        },
        {
          type: 'check',
          question: 'Why is redirection done in the child rather than in the parent shell before forking?',
          choices: [
            { text: 'If the parent redirected its own stdout, the shell\'s prompt and later output would also go into the file.', correct: true, why: 'Correct. The child\'s fd table is a private copy, so changing it affects only the command being run.' },
            { text: 'Only child processes are allowed to call dup2.', correct: false, why: 'Any process can call dup2. The issue is which process\'s table should change.' },
            { text: 'Because the file must be opened after exec.', correct: false, why: 'It must be opened before exec: after a successful exec, the shell\'s code is gone and cannot run.' },
          ],
        },
      ],
    },
    {
      id: 'ch13-main',
      number: '13.5',
      title: 'The complete main loop',
      blocks: [
        {
          type: 'p',
          html: `The pieces fit into one loop: print a prompt (only when the input is a terminal), read a line, parse it, handle empty lines and built-ins, then fork, redirect and exec in the child, and wait in the parent.`,
        },
        {
          type: 'note',
          title: 'Headers and constants tsh needs',
          html: `Above <code>parse</code>, <code>redirect</code> and <code>main</code>, tsh.c needs <code>#include</code>s for <code>&lt;stdio.h&gt;</code>, <code>&lt;stdlib.h&gt;</code>, <code>&lt;string.h&gt;</code>, <code>&lt;unistd.h&gt;</code> (fork, execvp, chdir, dup2, isatty), <code>&lt;fcntl.h&gt;</code> (open and the O_ flags) and <code>&lt;sys/wait.h&gt;</code> (waitpid and the W macros), plus a definition such as <code>#define MAXARGS 64</code>.`,
        },
        {
          type: 'code',
          language: 'c',
          caption: 'main() of tsh',
          code: `int main(void) {
    char *line = NULL;
    size_t cap = 0;
    char *argv[MAXARGS];

    while (1) {
        if (isatty(STDIN_FILENO)) { printf("tsh> "); fflush(stdout); }
        if (getline(&line, &cap, stdin) == -1)   /* Ctrl-D or end of input */
            break;
        int argc = parse(line, argv);
        if (argc == 0) continue;                 /* empty line */

        /* ---- built-ins: must run INSIDE the shell process ---- */
        if (strcmp(argv[0], "exit") == 0) break;
        if (strcmp(argv[0], "cd") == 0) {
            const char *dir = argc > 1 ? argv[1] : getenv("HOME");
            if (chdir(dir) != 0) perror("cd");
            continue;
        }

        /* ---- external command: fork, exec in child, wait in parent ---- */
        pid_t pid = fork();
        if (pid < 0) { perror("fork"); continue; }
        if (pid == 0) {
            if (redirect(argv) < 0) exit(1);
            execvp(argv[0], argv);
            fprintf(stderr, "tsh: %s: command not found\\n", argv[0]);
            exit(127);
        }
        int status;
        waitpid(pid, &status, 0);
        if (WIFEXITED(status) && WEXITSTATUS(status) != 0)
            printf("[exit status %d]\\n", WEXITSTATUS(status));
    }
    free(line);
    return 0;
}`,
        },
        {
          type: 'list',
          ordered: false,
          items: [
            '<code>isatty(STDIN_FILENO)</code> is true only when input comes from a terminal, so no prompt is printed when commands are piped in from a script.',
            '<code>fflush(stdout)</code> after the prompt is needed because the prompt has no newline; without it the prompt could sit in the stdout buffer while the shell waits for input.',
            '<code>if (argc == 0) continue;</code> protects the <code>strcmp(argv[0], ...)</code> calls below from a NULL <code>argv[0]</code>.',
            '<code>WIFEXITED</code> checks that the child exited normally (not killed by a signal), and <code>WEXITSTATUS</code> extracts its exit code from the packed status integer.',
          ],
        },
        {
          type: 'example',
          title: 'Worked example 13.1 — Testing the shell (real session)',
          intro: 'The test commands were piped into tsh from a script, so no prompt is printed (<code>isatty</code> is false). This is also how automated graders test shells. Input:<br><code>echo hello world</code><br><code>ls</code> (empty directory: prints nothing)<br><code>echo one two &gt; out.txt</code><br><code>cat out.txt</code><br><code>wc -w &lt; out.txt</code><br><code>cd /tmp</code><br><code>pwd</code><br><code>nosuchcmd</code><br><code>ls /nonexistent</code><br><code>exit</code><br><code>echo never printed</code>',
          steps: [
            'Output, in the order it appeared:<br><code>hello world</code><br><code>one two</code><br><code>2</code><br><code>/tmp</code><br><code>tsh: nosuchcmd: command not found</code><br><code>ls: cannot access \'/nonexistent\': No such file or directory</code><br><code>[exit status 127]</code><br><code>[exit status 2]</code>',
            '<code>echo hello world</code> prints normally, and <code>ls</code> in an empty directory prints nothing.',
            '<code>echo one two &gt; out.txt</code> prints nothing to the screen; <code>cat out.txt</code> shows <code>one two</code>, proving output redirection worked.',
            '<code>wc -w &lt; out.txt</code> prints <code>2</code> (two words), proving input redirection worked.',
            '<code>cd /tmp</code> then <code>pwd</code> prints <code>/tmp</code>: the built-in changed the shell\'s own directory, and the pwd child inherited it.',
            '<code>nosuchcmd</code>: execvp fails, the child prints the error to stderr and exits with 127. <code>ls /nonexistent</code>: ls prints its error and exits with 2.',
            '<code>exit</code> leaves the loop, so <code>echo never printed</code> is never run.',
            'The two "[exit status]" lines come <i>after</i> the error messages because stderr is unbuffered while the shell\'s stdout here is a pipe and therefore fully buffered: the shell\'s printf output sat in its buffer until the shell exited.',
          ],
          conclusion: 'Every feature works: redirection in both directions, cd changes the shell\'s directory, errors are reported, and exit stops before the last line. Running <code>valgrind --leak-check=full ./tsh</code> on a short session reported 0 errors and 0 bytes in use at exit.',
        },
        {
          type: 'note',
          title: 'The buffering rule behind the output order',
          html: `The C library buffers <code>stdout</code> differently depending on where it goes: <b>line-buffered</b> to a terminal (flushed at each newline), <b>fully buffered</b> to a pipe or file (flushed when the buffer fills, on <code>fflush</code>, or at exit). <code>stderr</code> is unbuffered. The children's error messages were written straight to stderr, while the shell's <code>[exit status]</code> lines waited in its stdout buffer until the shell exited.`,
        },
        {
          type: 'example',
          title: 'Worked example 13.2 — Connecting two commands with a pipe (the core of ls | wc)',
          intro: 'A standalone program, <code>pipeline</code>, that runs <code>cmd1 | cmd2</code> for two commands without arguments.',
          steps: [
            '<code>pipe(fd)</code> creates a pipe: <code>fd[0]</code> is the read end, <code>fd[1]</code> is the write end. Both are inherited by the children created next.',
            'The first child (left side) calls <code>dup2(fd[1], STDOUT_FILENO)</code> so its stdout goes into the pipe, closes both original pipe fds, and execs cmd1.',
            'The second child (right side) calls <code>dup2(fd[0], STDIN_FILENO)</code> so its stdin comes from the pipe, closes both original pipe fds, and execs cmd2.',
            'The parent closes both pipe ends and waits for both children.',
            'Result: in a directory with three files, <code>./pipeline ls wc</code> printed <code>3 3 6</code>, identical to the real <code>ls | wc</code>.',
          ],
          conclusion: 'The parent <b>must</b> close both pipe ends. If it keeps the write end open, wc never sees end-of-file and the pipeline hangs, which is the classic pipe bug.',
        },
        {
          type: 'code',
          language: 'c',
          caption: 'pipeline.c (main)',
          code: `int main(int argc, char *argv[]) {
    if (argc != 3) { fprintf(stderr, "usage: %s cmd1 cmd2\\n", argv[0]); return 1; }
    int fd[2];
    if (pipe(fd) == -1) { perror("pipe"); return 1; }

    pid_t a = fork();
    if (a == 0) {                        /* left side: stdout -> pipe */
        dup2(fd[1], STDOUT_FILENO);
        close(fd[0]); close(fd[1]);
        execlp(argv[1], argv[1], (char *)NULL);
        perror("exec cmd1"); exit(127);
    }
    pid_t b = fork();
    if (b == 0) {                        /* right side: stdin <- pipe */
        dup2(fd[0], STDIN_FILENO);
        close(fd[0]); close(fd[1]);
        execlp(argv[2], argv[2], (char *)NULL);
        perror("exec cmd2"); exit(127);
    }
    close(fd[0]); close(fd[1]);          /* parent MUST close both ends */
    waitpid(a, NULL, 0);
    waitpid(b, NULL, 0);
    return 0;
}`,
          output: `$ ./pipeline ls wc
3 3 6`,
        },
        {
          type: 'figure',
          html: `<div class="diagram flow"><div class="cell accent">child a: ls <small>fd 1 = pipe write end</small></div><div class="arrow">bytes →</div><div class="cell">pipe buffer (kernel)</div><div class="arrow">→</div><div class="cell accent">child b: wc <small>fd 0 = pipe read end</small></div></div>
<div class="diagram flow"><div class="cell muted">parent <small>closed fd[0] and fd[1]; waits for a and b</small></div></div>`,
          caption: 'After setup, the only open write end belongs to ls. When ls exits, the last write end closes, wc\'s read returns 0 (end-of-file), and wc prints its counts.',
        },
        {
          type: 'note',
          title: 'Why an open write end causes a hang',
          html: `A read on an empty pipe returns end-of-file only when <b>no process</b> holds the write end open. The pipe's write end exists in the parent and in both children after fork. If the parent, or wc itself, keeps a copy of <code>fd[1]</code> open, the kernel assumes more data might still arrive, so wc blocks forever waiting for it, and the parent blocks forever in <code>waitpid(b, ...)</code>.`,
        },
        {
          type: 'check',
          question: 'In pipeline.c, the right-hand child forgets <code>close(fd[1])</code>. What happens?',
          choices: [
            { text: 'wc hangs after ls finishes, because wc itself still holds a write end, so its read never returns end-of-file.', correct: true, why: 'Correct. Even a process\'s own copy of the write end keeps the pipe "open for writing".' },
            { text: 'Nothing; only the parent\'s copy of fd[1] matters.', correct: false, why: 'Every copy matters. End-of-file arrives only when all write ends in all processes are closed.' },
            { text: 'ls fails with a broken pipe error.', correct: false, why: 'A broken pipe happens when there is no reader. Here the reader exists; the problem is the reader never sees EOF.' },
          ],
        },
      ],
    },
    {
      id: 'ch13-tips',
      number: '13.6',
      title: 'Tips for other common assignments',
      blocks: [
        {
          type: 'table',
          caption: 'Technical advice for common OS projects',
          headers: ['Project', 'Key advice'],
          rows: [
            ['<b>Multithreaded programs</b> (parallel sum, matrix multiply, producer–consumer)', 'Give each thread its own argument struct (sharing one struct whose fields change in the loop is a classic bug). Protect every shared variable, or better, have each thread write a private result that main combines after <code>pthread_join</code>. Test with 1, 2, 8 and 64 threads, and run the program 1,000 times in a shell loop. Use <code>valgrind --tool=helgrind</code> or compile with <code>-fsanitize=thread</code> to detect races.'],
            ['<b>Scheduler simulators</b> (FCFS/SJF/RR, given a process file)', 'Use an event-driven loop with an explicit ready queue (a linked list or circular array). Implement and test FCFS first. Write down your tie-breaking rules and arrival-versus-preemption ordering, since they decide the output. Check your output against the hand-worked CPU scheduling examples.'],
            ['<b>Memory allocators</b> (your own malloc/free)', 'Keep a header before each block (size + free flag). Implement first fit, then add <b>splitting</b> (cut a big free block) and <b>coalescing</b> (merge adjacent free blocks on <code>free</code>). Return 8- or 16-byte-aligned pointers. Print the heap\'s block list in a debug function, and test random malloc/free sequences.'],
            ['<b>Page-replacement simulators</b>', 'Read the reference string, and keep frames as an array plus per-frame metadata (load time, last use, reference bit). Verify your fault counts against the hand-worked page-replacement tables and the Belady example.'],
            ['<b>Kernel modules / system calls</b> (in a VM)', 'Always work in a virtual machine and take snapshots. Use <code>printk</code> and <code>dmesg</code> for output. Never dereference user pointers directly; use <code>copy_from_user</code>.'],
          ],
        },
        {
          type: 'note',
          title: 'Why the multithreading tips work',
          html: `If main passes the address of one shared struct (or of the loop variable) to every thread and then changes it for the next thread, threads may start after the change and all see the same or wrong values. A separate struct per thread removes the sharing. Running a racy program many times matters because a race shows up only under particular interleavings; one successful run proves nothing. helgrind and ThreadSanitizer instrument memory accesses and report unsynchronized ones even when the output happens to be right.`,
        },
        {
          type: 'note',
          title: 'Why copy_from_user?',
          html: `A pointer passed into a system call comes from an untrusted user process. It may be invalid, point into kernel memory, or refer to a page that is not resident. <code>copy_from_user</code> checks that the address range belongs to user space and handles page faults safely; dereferencing it directly could crash the kernel or let a user read or write kernel memory.`,
        },
        {
          type: 'mistakes',
          title: 'Common shell-project bugs',
          items: [
            'Forgetting <code>exit()</code> after a failed <code>execvp</code>, which leaves a second shell running as the child.',
            'Running <code>cd</code> in a child, so nothing changes.',
            'Forgetting the NULL at the end of argv, so <code>execvp</code> reads garbage.',
            'Not handling an empty line, so <code>argv[0]</code> is NULL and <code>strcmp</code> crashes.',
            'Redirecting in the parent, so the shell\'s own prompt goes into the file.',
            'Not closing pipe ends, so the pipeline hangs forever.',
            'Not reaping background children, which leaves zombies. Use <code>waitpid(-1, &amp;s, WNOHANG)</code> in the loop or a <code>SIGCHLD</code> handler.',
          ],
        },
        {
          type: 'check',
          question: 'A shell runs background jobs but never reaps them. What accumulates, and why?',
          choices: [
            { text: 'Zombie processes: each finished child keeps its process-table entry (holding its exit status) until the parent waits for it.', correct: true, why: 'Correct. A non-blocking <code>waitpid(-1, &amp;s, WNOHANG)</code> loop or a SIGCHLD handler collects them.' },
            { text: 'Orphan processes, which are adopted by init and run forever.', correct: false, why: 'Orphans arise when the parent exits first. Here the parent (the shell) is alive but not waiting.' },
            { text: 'Open pipe ends, which cause hangs.', correct: false, why: 'Unclosed pipe ends are a separate bug; failure to wait produces zombies.' },
          ],
        },
      ],
    },
  ],
  checkYourself: [
    { q: 'Why must <code>cd</code> be a built-in?', a: 'The current directory belongs to each process. A child\'s <code>chdir</code> would change only the child\'s directory, and the child then exits, so the shell must call <code>chdir</code> itself.' },
    { q: 'Where (parent or child) and when (before or after exec) do you set up redirection, and why?', a: 'In the child, after fork and before exec. The open file descriptors survive exec, and the shell\'s own fds are not disturbed.' },
    { q: 'What does <code>dup2(fd, 1)</code> do?', a: 'It makes fd 1 (stdout) refer to the same open file as <code>fd</code>, so everything written to stdout goes there.' },
    { q: 'Why must argv end with NULL?', a: '<code>execvp</code> has no length argument. It stops at the NULL pointer, and without one it reads past the array.' },
  ],
  quiz: [
    {
      id: 'ch13-q1',
      question: 'A program runs <code>fork()</code> and then <code>execvp("ls", argv)</code> in the child, and the exec succeeds. Which statement is true?',
      choices: [
        { text: 'The line after execvp in the child runs after ls finishes.', correct: false, why: 'A successful exec replaces the child\'s program; the old code, including the next line, no longer exists.' },
        { text: 'The child keeps its PID and open file descriptors, but its code and data are replaced by ls.', correct: true, why: 'Correct. exec keeps the process (PID, fd table, current directory) and swaps the program.' },
        { text: 'execvp creates a new process for ls, and the child continues.', correct: false, why: 'exec never creates a process; that is fork\'s job.' },
        { text: 'The parent\'s code is replaced by ls too.', correct: false, why: 'exec affects only the calling process.' },
      ],
    },
    {
      id: 'ch13-q2',
      question: 'The input line is <code>"  cat   file.txt  \\n"</code>. What does <code>parse</code> return, and what is argv?',
      choices: [
        { text: '2; argv = ["cat", "file.txt", NULL]', correct: true, why: 'Correct. strtok skips leading, repeated and trailing delimiters (including the newline), so there are exactly two words.' },
        { text: '6; empty strings are stored for each extra space', correct: false, why: 'strtok never returns empty tokens; runs of delimiters count as one separator.' },
        { text: '2; argv = ["cat", "file.txt\\n", NULL]', correct: false, why: 'The newline is in the delimiter set " \\t\\n", so it is stripped.' },
        { text: '3; argv ends with an empty string instead of NULL', correct: false, why: 'parse explicitly stores NULL after the last word and returns the word count.' },
      ],
    },
    {
      id: 'ch13-q3',
      question: 'In tsh, why does <code>redirect()</code> remove "&gt;" and the file name from argv before exec?',
      choices: [
        { text: 'Otherwise the program would receive "&gt;" and the file name as ordinary arguments (e.g. echo would print them).', correct: true, why: 'Correct. Redirection is shell syntax; the program must see only its real arguments.' },
        { text: 'execvp refuses to run if argv contains special characters.', correct: false, why: 'execvp passes any strings through unchanged; the program would just misinterpret them.' },
        { text: 'To free memory used by those strings.', correct: false, why: 'The strings live in the line buffer; nothing is freed by compacting argv.' },
        { text: 'Because dup2 needs the file name to be at the end of argv.', correct: false, why: 'dup2 works on file descriptors, not on argv.' },
      ],
    },
    {
      id: 'ch13-q4',
      question: 'What would happen if tsh did <code>open</code> + <code>dup2(fd, 1)</code> for "&gt; out.txt" in the parent before forking, and never undid it?',
      choices: [
        { text: 'Only the command\'s output goes to out.txt, as intended.', correct: false, why: 'The parent\'s fd 1 is now the file too, permanently.' },
        { text: 'The shell\'s later output, including its prompt and status lines, also goes into out.txt.', correct: true, why: 'Correct. This is the listed bug "redirecting in the parent".' },
        { text: 'The command fails because the file is already open.', correct: false, why: 'A file can be open in several processes at once; the problem is the parent\'s fd table.' },
        { text: 'The redirection is lost at fork.', correct: false, why: 'fork copies the fd table, so the child would inherit the redirection; the parent would keep it too.' },
      ],
    },
    {
      id: 'ch13-q5',
      question: 'A user types <code>cd</code> with no argument in tsh. What happens?',
      choices: [
        { text: 'perror prints an error because argv[1] is NULL.', correct: false, why: 'The code checks <code>argc &gt; 1</code> and only uses argv[1] when it exists.' },
        { text: 'The shell forks a child to run /usr/bin/cd.', correct: false, why: 'cd is caught as a built-in before the fork.' },
        { text: 'The shell changes to the directory in $HOME.', correct: true, why: 'Correct. <code>dir = argc &gt; 1 ? argv[1] : getenv("HOME")</code>, as real shells do.' },
        { text: 'The directory stays the same and nothing is printed.', correct: false, why: 'chdir is called with $HOME, so the directory changes.' },
      ],
    },
    {
      id: 'ch13-q6',
      question: 'The pipeline program\'s parent closes <code>fd[0]</code> but forgets <code>close(fd[1])</code>. What is the symptom?',
      choices: [
        { text: 'ls fails with "Bad file descriptor".', correct: false, why: 'ls\'s stdout is its own dup of the write end, unaffected by the parent.' },
        { text: 'wc prints its counts and the program exits normally.', correct: false, why: 'wc cannot finish: it never sees end-of-file.' },
        { text: 'wc waits forever for end-of-file, and the parent hangs in waitpid for wc.', correct: true, why: 'Correct. While any write end is open, the kernel assumes more data may arrive.' },
        { text: 'The output appears twice.', correct: false, why: 'Holding a write end open does not duplicate data; nobody writes through the parent\'s copy.' },
      ],
    },
    {
      id: 'ch13-q7',
      question: 'tsh\'s stdout is a terminal (an interactive session). In which order do <code>tsh: nosuchcmd: command not found</code> and <code>[exit status 127]</code> appear?',
      choices: [
        { text: '"[exit status 127]" first, because the parent prints before the child runs.', correct: false, why: 'The parent prints only after waitpid returns, which is after the child printed its error and exited.' },
        { text: 'The error message, then "[exit status 127]" right after it.', correct: true, why: 'Correct. To a terminal, stdout is line-buffered, so the status line is flushed at its newline immediately. The reversed order in Worked example 13.1 happened only because stdout was a pipe.' },
        { text: 'Only the error message; the status is never printed to a terminal.', correct: false, why: 'The status is printed whenever the exit code is non-zero, regardless of where stdout goes.' },
        { text: 'The order is random each time.', correct: false, why: 'waitpid forces the order: the child finished (and wrote its unbuffered stderr message) before the parent prints.' },
      ],
    },
    {
      id: 'ch13-q8',
      question: 'Which <code>open</code> flags implement <code>&gt;&gt;</code> (append) instead of <code>&gt;</code>?',
      choices: [
        { text: '<code>O_WRONLY | O_CREAT | O_TRUNC</code>', correct: false, why: 'O_TRUNC empties the file first: that is plain <code>&gt;</code>.' },
        { text: '<code>O_RDONLY | O_APPEND</code>', correct: false, why: 'The file must be opened for writing, and O_CREAT is needed so a missing file is created.' },
        { text: '<code>O_WRONLY | O_CREAT</code> only', correct: false, why: 'Without O_APPEND (and without O_TRUNC), writes start at offset 0 and overwrite the beginning of the existing file.' },
        { text: '<code>O_WRONLY | O_CREAT | O_APPEND</code>', correct: true, why: 'Correct. O_APPEND makes every write go to the current end of the file.' },
      ],
    },
    {
      id: 'ch13-q9',
      question: 'A shell loop calls <code>fork()</code> for each of 5 commands in a row, and each child execs and exits. Without any waiting, how many zombies exist at the end (assuming the shell is still running)?',
      choices: [
        { text: '0', correct: false, why: 'Zombies are reaped only by wait/waitpid (or by the parent exiting). Exiting alone is not enough.' },
        { text: '5', correct: true, why: 'Correct. Every exited child keeps its entry until the shell waits for it.' },
        { text: '1', correct: false, why: 'Each child is separate; each leaves its own zombie.' },
        { text: '32', correct: false, why: '2<sup>5</sup> would apply if every child also kept forking. Here only the shell forks, and the children exec.' },
      ],
    },
    {
      id: 'ch13-q10',
      question: 'In the pipe extension of tsh, why must the right-hand child call <code>dup2(fd[0], 0)</code> rather than simply passing <code>fd[0]</code> to the program somehow?',
      choices: [
        { text: 'Programs like wc read from fd 0 by convention; dup2 makes the pipe be fd 0 so the unmodified program reads from it.', correct: true, why: 'Correct. The program does not know about the pipe; it just reads standard input, which now is the pipe.' },
        { text: 'Pipes can only be read through fd 0.', correct: false, why: 'A pipe\'s read end can be any descriptor; fd 0 is just what the program expects to read.' },
        { text: 'dup2 creates the pipe buffer.', correct: false, why: 'pipe() creates the pipe; dup2 only rearranges descriptors.' },
        { text: 'execvp closes every descriptor except 0, 1 and 2.', correct: false, why: 'exec keeps all open descriptors (unless marked close-on-exec); that is why the extra pipe fds must be closed explicitly.' },
      ],
    },
  ],
  practice: [
    {
      id: 'ch13-p1',
      level: 'Easy',
      prompt: 'What happens in tsh if the user types a line that contains only spaces? Point to the line of code that handles it.',
      answer: `<code>strtok</code> finds no tokens, so <code>parse</code> returns 0, and the line <code>if (argc == 0) continue;</code> skips back to the prompt. Without that check, <code>strcmp(argv[0], …)</code> would dereference NULL and crash.`,
    },
    {
      id: 'ch13-p2',
      level: 'Easy',
      prompt: 'Add a built-in <code>pwd</code> to tsh (even though /bin/pwd exists). Write the code.',
      answer: `Add this before the <code>cd</code> check (tested in an extended version, <code>tsh2.c</code>). <code>getcwd</code> fills the buffer with the shell's current directory and returns NULL on error.`,
      answerCode: `if (strcmp(argv[0], "pwd") == 0) {
    char buf[4096];
    if (getcwd(buf, sizeof buf)) printf("%s\\n", buf);
    else perror("pwd");
    continue;
}`,
    },
    {
      id: 'ch13-p3',
      level: 'Medium',
      prompt: 'Add support for <code>&gt;&gt;</code> (append). Which open flags change?',
      answer: `Use <code>O_WRONLY | O_CREAT | O_APPEND</code> instead of <code>O_TRUNC</code>. In the test, two runs of <code>echo a &gt;&gt; log.txt</code> and <code>echo b &gt;&gt; log.txt</code>, then <code>cat log.txt</code>, printed <code>a</code> then <code>b</code>.<br>Check for <code>"&gt;&gt;"</code> before <code>"&gt;"</code> in the redirect loop. Since the comparison is on whole tokens this is not strictly needed, but it is a good habit.`,
    },
    {
      id: 'ch13-p4',
      level: 'Medium',
      prompt: 'Add background jobs: if the last word is <code>&amp;</code>, do not wait for the child. What must you add so that finished background children do not become zombies?',
      answer: `If the last word is <code>&amp;</code>, remove it (<code>argv[--argc] = NULL;</code>), fork and exec as usual, but have the parent print the PID and continue instead of waiting.<br>To avoid zombies, reap finished children without blocking at the top of every loop iteration: <code>while (waitpid(-1, NULL, WNOHANG) &gt; 0) ;</code>. (Or install a <code>SIGCHLD</code> handler that does the same.)<br>In the test, <code>sleep 1 &amp;</code> followed by <code>sleep 2</code> and then <code>ps</code> showed no zombie <code>sleep</code>.`,
    },
    {
      id: 'ch13-p5',
      level: 'Medium',
      prompt: 'Explain why the "[exit status …]" lines in Worked example 13.1 appeared after both error messages. How would you make the output appear in the "natural" order?',
      answer: `The shell's stdout was a pipe in that test, so the shell's <code>printf</code> output was fully buffered in memory until the shell exited. The children's error messages went to stderr, which is unbuffered, and appeared immediately.<br>Fix: call <code>fflush(stdout)</code> after each status <code>printf</code>, print status lines to stderr, or make stdout line-buffered with <code>setvbuf(stdout, NULL, _IOLBF, 0)</code>.`,
    },
    {
      id: 'ch13-p6',
      level: 'Exam',
      prompt: 'Describe how you would extend tsh to support a single pipe <code>cmd1 args | cmd2 args</code>, using the pipeline program as a guide. List the system calls in order for the parent and both children.',
      answer: `Split argv at the <code>"|"</code> token into a left argv and a right argv (replace <code>"|"</code> with NULL).<ul>
<li><b>Parent</b>: <code>pipe(fd)</code>, then <code>fork()</code> for the left child, then <code>fork()</code> for the right child, then <code>close(fd[0])</code> and <code>close(fd[1])</code>, then <code>waitpid</code> on both.</li>
<li><b>Left child</b>: <code>dup2(fd[1], 1)</code>, <code>close(fd[0])</code>, <code>close(fd[1])</code>, then <code>execvp(left[0], left)</code>.</li>
<li><b>Right child</b>: <code>dup2(fd[0], 0)</code>, <code>close(fd[0])</code>, <code>close(fd[1])</code>, then <code>execvp(right[0], right)</code>.</li>
</ul>Every process must close the pipe ends it does not use, or the reader never gets EOF.`,
    },
  ],
};
