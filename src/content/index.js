// Curriculum: chapters 2–16 of the COP 4610 study guide (the guide's Chapter 1, on study methods, is intentionally not included).
import c0 from './ch02-foundations.js';
import c1 from './ch03-c-linux.js';
import c2 from './ch04-processes.js';
import c3 from './ch05-threads.js';
import c4 from './ch06-scheduling.js';
import c5 from './ch07-synchronization.js';
import c6 from './ch08-deadlock.js';
import c7 from './ch09-main-memory.js';
import c8 from './ch10-virtual-memory.js';
import c9 from './ch11-storage.js';
import c10 from './ch12-io-protection.js';
import c11 from './ch13-projects.js';
import c12 from './ch14-cloud.js';
import c13 from './ch15-case-studies.js';
import c14 from './ch16-review.js';

export const chapters = [c0, c1, c2, c3, c4, c5, c6, c7, c8, c9, c10, c11, c12, c13, c14].sort((a, b) => a.number - b.number);
