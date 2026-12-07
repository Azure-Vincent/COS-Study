import { h } from '../lib/dom.js';
import { mountScheduler } from './scheduler.js';
import { mountPageReplacement } from './pageReplacement.js';
import { mountBankers } from './bankers.js';
import { mountDisk } from './disk.js';
import { mountAddressTranslation, mountMemoryAllocation, mountEat, mountInodeSize, mountAmdahl, mountForkTree } from './memory.js';
import { mountRaceCondition, mountProcessStates } from './concurrency.js';

export const WIDGET_REGISTRY = {
  scheduler: { mount: mountScheduler, title: 'CPU scheduling', chapter: 'cpu-scheduling' },
  pageReplacement: { mount: mountPageReplacement, title: 'Page replacement', chapter: 'virtual-memory' },
  bankers: { mount: mountBankers, title: "Banker's algorithm", chapter: 'deadlock' },
  diskScheduling: { mount: mountDisk, title: 'Disk scheduling', chapter: 'storage-file-systems' },
  addressTranslation: { mount: mountAddressTranslation, title: 'Address translation', chapter: 'main-memory' },
  memoryAllocation: { mount: mountMemoryAllocation, title: 'First / best / worst fit', chapter: 'main-memory' },
  raceCondition: { mount: mountRaceCondition, title: 'Race condition', chapter: 'synchronization' },
  processStates: { mount: mountProcessStates, title: 'Process states', chapter: 'processes' },
  eat: { mount: mountEat, title: 'TLB effective access time', chapter: 'main-memory' },
  inodeSize: { mount: mountInodeSize, title: 'Inode file size', chapter: 'storage-file-systems' },
  amdahl: { mount: mountAmdahl, title: "Amdahl's law", chapter: 'threads' },
  forkTree: { mount: mountForkTree, title: 'fork() tree', chapter: 'processes' },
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
