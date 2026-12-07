import { h } from '../lib/dom.js';
import { mountScheduler } from './scheduler.js';
import { mountPageReplacement } from './pageReplacement.js';
import { mountBankers } from './bankers.js';
import { mountDisk } from './disk.js';
import { mountAddressTranslation, mountMemoryAllocation, mountEat, mountInodeSize, mountAmdahl, mountForkTree } from './memory.js';
import { mountRaceCondition, mountProcessStates } from './concurrency.js';

export const WIDGET_REGISTRY = {
  scheduler: { mount: mountScheduler, title: 'CPU scheduling', chapter: 'cpu-scheduling', description: 'Build a process table and watch FCFS, SJF, SRTF, priority, round robin and MLFQ produce Gantt charts and waiting times.', icon: 'clock' },
  pageReplacement: { mount: mountPageReplacement, title: 'Page replacement', chapter: 'virtual-memory', description: 'Step through FIFO, LRU, OPT and Clock on any reference string and count the page faults.', icon: 'list' },
  bankers: { mount: mountBankers, title: "Banker's algorithm", chapter: 'deadlock', description: 'Run the safety algorithm, test resource requests and detect deadlock with editable matrices.', icon: 'target' },
  diskScheduling: { mount: mountDisk, title: 'Disk scheduling', chapter: 'storage-file-systems', description: 'Compare FCFS, SSTF, SCAN, LOOK, C-SCAN and C-LOOK head movement on a request queue.', icon: 'chart' },
  addressTranslation: { mount: mountAddressTranslation, title: 'Address translation', chapter: 'main-memory', description: 'Split a logical address into page number and offset, then map it through a page table.', icon: 'arrowRight' },
  memoryAllocation: { mount: mountMemoryAllocation, title: 'First / best / worst fit', chapter: 'main-memory', description: 'Place processes into free holes with first, best and worst fit and see what is left over.', icon: 'list' },
  raceCondition: { mount: mountRaceCondition, title: 'Race condition', chapter: 'synchronization', description: 'Interleave two threads incrementing a shared counter and watch an update get lost.', icon: 'alert' },
  processStates: { mount: mountProcessStates, title: 'Process states', chapter: 'processes', description: 'Move a process through new, ready, running, waiting and terminated with valid transitions.', icon: 'refresh' },
  eat: { mount: mountEat, title: 'TLB effective access time', chapter: 'main-memory', description: 'Compute effective memory access time from TLB hit ratio and access times.', icon: 'clock' },
  inodeSize: { mount: mountInodeSize, title: 'Inode file size', chapter: 'storage-file-systems', description: 'Work out the largest file an inode can address with direct and indirect blocks.', icon: 'book' },
  amdahl: { mount: mountAmdahl, title: "Amdahl's law", chapter: 'threads', description: 'See how the serial fraction limits speedup as you add cores.', icon: 'chart' },
  forkTree: { mount: mountForkTree, title: 'fork() tree', chapter: 'processes', description: 'Trace how repeated fork() calls multiply processes and what gets printed.', icon: 'plus' },
};

export function mountWidget(name, props) {
  const w = WIDGET_REGISTRY[name];
  if (!w) return h('p', { class: 'widget-error' }, `Unknown widget: ${name}`);
  try {
    return w.mount(props);
  } catch (err) {
    console.error(err);
    return h('p', { class: 'widget-error', role: 'alert' }, `This simulator could not start: ${err.message}`);
  }
}
