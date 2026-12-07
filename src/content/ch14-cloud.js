// Chapter 14: Introduction to cloud computing

const box = (x, y, w, h, label, extra = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="none" stroke="currentColor" ${extra}/>` +
  `<text x="${x + w / 2}" y="${y + h / 2 + 4}" text-anchor="middle" font-size="12" fill="currentColor">${label}</text>`;

const hypervisorSvg = `<svg viewBox="0 0 660 260" width="100%" role="img" aria-label="Type 1 and Type 2 hypervisor stacks">
<title>Type 1 (bare metal) versus Type 2 (hosted) hypervisor</title>
<text x="160" y="16" text-anchor="middle" font-size="13" font-weight="bold" fill="currentColor">Type 1 (bare metal)</text>
${box(10, 28, 92, 32, 'App')}${box(114, 28, 92, 32, 'App')}${box(218, 28, 92, 32, 'App')}
${box(10, 70, 92, 32, 'Guest OS')}${box(114, 70, 92, 32, 'Guest OS')}${box(218, 70, 92, 32, 'Guest OS')}
${box(10, 112, 300, 32, 'Hypervisor', 'stroke-width="2"')}
${box(10, 154, 300, 32, 'Hardware')}
<text x="500" y="16" text-anchor="middle" font-size="13" font-weight="bold" fill="currentColor">Type 2 (hosted)</text>
${box(350, 28, 92, 32, 'App')}${box(454, 28, 92, 32, 'App')}
${box(350, 70, 92, 32, 'Guest OS')}${box(454, 70, 92, 32, 'Guest OS')}
${box(350, 112, 196, 32, 'Hypervisor (an app)', 'stroke-width="2"')}
${box(558, 28, 92, 116, 'Host apps')}
${box(350, 154, 300, 32, 'Host OS')}
${box(350, 196, 300, 32, 'Hardware')}
</svg>`;

export default {
  id: 'ch14',
  number: 14,
  slug: 'cloud-computing',
  title: 'Introduction to cloud computing',
  unit: 'Systems in practice',
  summary: 'Renting computers over the network: service models, hypervisors, two-level address translation, containers, and OS ideas at data-center scale.',
  bigIdea: `<p>Cloud computing means <b>renting computing power over the internet</b> instead of owning the machines. You ask for "a server with 4 CPUs and 16 GB of RAM," and seconds later you have one. When you're done, you hand it back and stop paying. Think of it like electricity: you don't build a power plant, you plug in and pay for what you use.</p>
<p>What makes this possible is an operating-systems idea you already know: <b>virtualization</b>. An OS gives each process the illusion of its own CPU and its own memory. A cloud provider goes one level further and gives each customer the illusion of an <em>entire computer</em>. Everything in this chapter is an OS concept (scheduling, address translation, protection, isolation) applied at a larger scale.</p>`,
  objectives: [
    'Name NIST\'s five essential characteristics of cloud computing and choose the right service model (IaaS, PaaS, SaaS, FaaS) for a scenario.',
    'Distinguish Type 1 and Type 2 hypervisors and explain how trap-and-emulate virtualizes a CPU, including the Popek–Goldberg condition.',
    'Count the memory references of a nested-paging TLB miss and reason about overcommitment, ballooning and page sharing.',
    'Explain how containers differ from VMs, and what namespaces and cgroups each control.',
    'Compute autoscaling savings and availability ("nines") with and without redundancy.',
  ],
  sections: [
    {
      id: 'ch14-what-is-cloud',
      number: '14.1',
      title: 'What "the cloud" is',
      blocks: [
        { type: 'keyIdea', title: 'NIST\'s definition: five essential characteristics', html: `<p>The U.S. National Institute of Standards and Technology (NIST, Special Publication 800-145) defines cloud computing by five characteristics:</p>
<ol>
<li><b>On-demand self-service:</b> you get resources yourself, through a website or API, without calling anyone.</li>
<li><b>Broad network access:</b> you reach them over the network from any device.</li>
<li><b>Resource pooling:</b> the provider's hardware is shared by many customers (<b>multi-tenancy</b>), and you don't know or care which physical machine you're on.</li>
<li><b>Rapid elasticity:</b> you can grow or shrink quickly, often automatically.</li>
<li><b>Measured service:</b> usage is metered and you pay for what you use (per second, per GB, per request).</li>
</ol>` },
        { type: 'note', title: 'Why these five, and not "it runs on someone else\'s computer"?', html: `Renting a server in a colocation rack is "someone else's computer" but is not cloud: you call a salesperson (no self-service), you pay monthly whether you use it or not (not measured), and getting a second one takes weeks (not elastic). The five characteristics together are what make the cloud behave like a utility. Resource pooling is the economic engine: because many tenants share the hardware and rarely all peak at once, the provider can keep its machines busy and charge each customer only for their share.` },
        { type: 'heading', text: 'Service models: how much does the provider manage for you?' },
        { type: 'table', caption: 'Service models, from most control (IaaS) to least (SaaS), plus FaaS', headers: ['Model', 'You get', 'You manage', 'Provider manages', 'Examples'], rows: [
          ['<b>IaaS</b> (Infrastructure as a Service)', 'Virtual machines, storage, networks', 'OS, runtime, your app, your data', 'Physical hardware, hypervisor, data center', 'Amazon EC2, Azure Virtual Machines, Google Compute Engine'],
          ['<b>PaaS</b> (Platform as a Service)', 'A place to deploy your code', 'Your app and data', 'Everything below: OS, runtime, scaling', 'Google App Engine, Heroku, Azure App Service'],
          ['<b>SaaS</b> (Software as a Service)', 'A finished application', 'Only your settings and data', 'Everything else', 'Gmail, Microsoft 365, Salesforce'],
          ['<b>FaaS / serverless</b>', 'Functions that run when an event happens', 'Function code only', 'Servers, scaling to zero, starting instances', 'AWS Lambda, Azure Functions, Google Cloud Functions'],
        ] },
        { type: 'p', html: `A useful memory hook: going down from IaaS to SaaS, <b>you manage less and control less</b>. Each step hands one more layer of the software stack (hardware → OS → runtime → application) to the provider. FaaS sits between PaaS and SaaS: you still write code, but only small event-triggered functions, and the provider even decides when instances exist ("scaling to zero" means no instance runs, and you pay nothing, while no events arrive).` },
        { type: 'definitions', title: 'Deployment models (also NIST)', items: [
          { term: 'Public cloud', html: 'A shared provider such as AWS, used by many unrelated customers.' },
          { term: 'Private cloud', html: 'Cloud infrastructure run for one organization only (its own).' },
          { term: 'Hybrid cloud', html: 'A mix of public and private clouds connected together.' },
          { term: 'Community cloud', html: 'Shared by organizations with common needs (for example, several agencies with the same compliance rules).' },
        ] },
        { type: 'example', title: 'Worked example 14.1 — Choosing a service model', intro: 'The question to ask every time: <b>what is the lowest layer the customer needs to control?</b> Pick the model that hands over everything below that layer.', steps: [
          'A student team wants to run a website without touching servers or the OS. They supply code only → <b>PaaS</b>.',
          'A lab needs a Linux machine where it can install a custom kernel module. It needs control of the OS → <b>IaaS</b>. (PaaS won\'t let you touch the kernel.)',
          'The university wants email for all students. It just wants the finished app → <b>SaaS</b>.',
          'Resize every photo uploaded to a storage bucket, a few hundred times a day. Short bursts triggered by events, idle the rest of the time → <b>FaaS</b>. You pay only for the seconds each resize runs.',
        ] },
        { type: 'check', question: 'A company wants to run its own database tuning scripts that change Linux kernel parameters (<code>sysctl</code>) on the database server. Which is the highest-level service model that still works?', choices: [
          { text: 'IaaS', correct: true, why: 'Changing kernel parameters means controlling the OS. IaaS is the only model where the customer manages the OS; everything above it hands the OS to the provider.' },
          { text: 'PaaS', correct: false, why: 'In PaaS the provider manages the OS and runtime; you only deploy application code, so you cannot change kernel settings.' },
          { text: 'FaaS', correct: false, why: 'FaaS gives even less control than PaaS: you supply a function, and the provider owns the servers and their OS.' },
          { text: 'SaaS', correct: false, why: 'SaaS hands you a finished application. You control only its settings and your data, nowhere near the kernel.' },
        ] },
      ],
    },
    {
      id: 'ch14-virtualization',
      number: '14.2',
      title: 'Virtualization: the OS idea underneath the cloud',
      blocks: [
        { type: 'definitions', title: 'Definitions', items: [
          { term: 'Virtual machine (VM)', html: 'A software imitation of a whole computer (CPU, memory, disks, network card) that runs a complete <b>guest OS</b>.' },
          { term: 'Hypervisor (virtual machine monitor, VMM)', html: 'The software layer that creates VMs and shares the real hardware among them, the way an OS shares the CPU among processes. The machine it runs on is the <b>host</b>.' },
          { term: 'Type 1 (bare-metal) hypervisor', html: 'Runs directly on the hardware, with no host OS underneath. Used in data centers. Examples: VMware ESXi, Xen, Microsoft Hyper-V, KVM (which turns the Linux kernel itself into a hypervisor).' },
          { term: 'Type 2 (hosted) hypervisor', html: 'Runs as an ordinary application on top of a normal OS. Used on laptops. Examples: VirtualBox, VMware Workstation, Parallels.' },
        ] },
        { type: 'figure', html: hypervisorSvg, caption: 'A Type 1 hypervisor sits directly on the hardware. A Type 2 hypervisor is an application running on a host OS, next to the host\'s other apps.' },
        { type: 'note', title: 'Why data centers use Type 1', html: 'With no host OS in the way, a Type 1 hypervisor controls the hardware directly: fewer layers to cross on every trap (better performance), and a much smaller trusted code base between tenants (better isolation). A Type 2 hypervisor is convenient on a laptop because you keep your normal OS and apps, but every VM depends on that host OS and competes with its other programs.' },
        { type: 'heading', text: 'How do you virtualize a CPU? Trap-and-emulate' },
        { type: 'p', html: 'The guest OS was written to run in kernel mode, so it will try to execute <b>privileged instructions</b> (disable interrupts, load a new page table). The hypervisor can\'t let it, or one guest could take over the whole machine. The classic solution, <b>trap-and-emulate</b>, reuses the user/kernel mode split:' },
        { type: 'list', ordered: true, items: [
          'The guest OS actually runs in <b>user mode</b>.',
          'When it executes a privileged instruction, the hardware <b>traps</b> to the hypervisor, the same way a system call traps to the kernel.',
          'The hypervisor <b>emulates</b> the instruction\'s effect on that VM\'s virtual state only (for example, it marks "interrupts disabled" for that VM), then resumes the guest.',
        ] },
        { type: 'keyIdea', title: 'The Popek and Goldberg condition (1974)', html: 'Trap-and-emulate works only if every <b>sensitive</b> instruction (one that reads or changes machine state) is also <b>privileged</b> (traps in user mode). If some sensitive instruction runs in user mode <em>without</em> trapping, the hypervisor never sees it and cannot fake its effect, so the guest observes or changes real machine state.' },
        { type: 'p', html: 'Older x86 processors broke that rule: some sensitive instructions silently behaved differently in user mode instead of trapping. (A classic case: <code>POPF</code> in user mode simply ignores the interrupt-enable flag instead of trapping, so a guest kernel that tries to disable interrupts this way silently fails.) Three fixes appeared:' },
        { type: 'definitions', title: 'Three ways around non-virtualizable x86', items: [
          { term: 'Binary translation', html: '(Early VMware) Scan the guest\'s kernel code and rewrite the problem instructions on the fly into sequences that call the hypervisor.' },
          { term: 'Paravirtualization', html: '(Xen, 2003) Modify the guest OS to call the hypervisor directly through <b>hypercalls</b> instead of using the problem instructions. Fast, but needs a modified guest.' },
          { term: 'Hardware-assisted virtualization', html: '(Intel VT-x, AMD-V, from the mid-2000s) The CPU gets a new mode for running guests, so they can run unmodified and trap cleanly. This is what most clouds use today.' },
        ] },
        { type: 'note', title: 'Trap-and-emulate is not slow all the time', html: 'Only sensitive instructions trap. Ordinary instructions (adds, loads, branches, most of any program) run directly on the real CPU at full speed. That is why a VM can run at close to native speed, unlike a full software emulator that interprets every instruction.' },
        { type: 'check', question: 'Why does trap-and-emulate run the guest <em>kernel</em> in user mode rather than in kernel mode?', choices: [
          { text: 'So that its privileged instructions trap to the hypervisor instead of acting on the real machine.', correct: true, why: 'Running in user mode is what turns every privileged instruction into a trap. The hypervisor then applies the effect to that VM\'s virtual state only.' },
          { text: 'Because user mode executes ordinary instructions faster than kernel mode.', correct: false, why: 'Ordinary instructions run at the same speed in either mode. The point is protection, not speed.' },
          { text: 'So the guest kernel can make system calls directly to the hardware.', correct: false, why: 'Nothing talks "directly to the hardware" through system calls. User mode is chosen precisely so the guest cannot touch real hardware state.' },
          { text: 'Because guest operating systems are written to run in user mode.', correct: false, why: 'The opposite: guest OSes are written to run in kernel mode, which is the whole problem trap-and-emulate solves.' },
        ] },
        { type: 'heading', text: 'How do you virtualize memory? Two levels of address translation' },
        { type: 'p', html: 'Normally one page table maps a process\'s virtual addresses to physical addresses. In a VM there are two mappings:' },
        { type: 'figure', html: `<div class="diagram flow">
<div class="cell">Guest virtual address</div><div class="arrow">guest OS page tables →</div>
<div class="cell warn">Guest "physical" address</div><div class="arrow">hypervisor's tables →</div>
<div class="cell accent">Host physical address</div>
</div>`, caption: 'The guest believes its "physical" addresses are real memory. The hypervisor adds a second translation to real (host) physical memory.' },
        { type: 'list', ordered: false, items: [
          '<b>Guest virtual → guest "physical":</b> managed by the guest OS\'s page tables. The guest believes this is real memory.',
          '<b>Guest physical → host physical:</b> managed by the hypervisor.',
        ] },
        { type: 'p', html: 'Older systems combined both into <b>shadow page tables</b> kept by the hypervisor, which had to update them every time the guest changed its own tables (each such change had to trap). Modern CPUs do both walks in hardware with <b>nested paging</b> (Intel EPT, AMD NPT). That\'s simpler and faster overall, but a <b>TLB miss becomes much more expensive</b>. The TLB matters even more in VMs.' },
        { type: 'example', title: 'Worked example 14.2 — The cost of a TLB miss with nested paging', intro: 'Both the guest and the host use 4-level page tables. On a TLB miss, how many memory references can it take to translate one address?', steps: [
          'The guest page walk reads 4 guest page-table entries. But each of those entries lives at a <b>guest-physical</b> address, which must itself be translated by a full 4-level host walk before it can be read. That is 4 entries × (4 host reads + 1 read of the entry itself) = <b>20</b> references.',
          'The guest walk ends with a guest-physical address for the data. Translating that takes one more host walk: <b>4</b> references.',
          'Total: 20 + 4 = <b>24</b> memory references, versus 4 without virtualization. A general formula for an n-level guest and an m-level host is <b>n·m + n + m</b>. Here: 16 + 4 + 4 = 24.',
        ], conclusion: 'This is why hypervisors favor <b>large pages</b> (fewer levels) and why TLB hit ratios matter even more in the cloud. (The same count can be written (n + 1)(m + 1) − 1.)' },
        { type: 'widget', name: 'eat', props: { memoryTime: 100, tlbTime: 0, hitRatio: 0.98, levels: 4 }, caption: 'This calculator models a native (non-virtualized) 4-level page table: a TLB miss costs 4 table reads plus the data access. Lower the hit ratio and watch EAT climb. Then imagine each miss costing 24 table reads instead of 4, as in nested paging: a high TLB hit ratio is what keeps VMs fast.' },
        { type: 'reveal', prompt: 'A guest uses 2-level page tables and the host uses 4-level page tables. Worst-case references to translate one address after a TLB miss?', answer: 'n·m + n + m = 2·4 + 2 + 4 = <b>14</b>. Each of the 2 guest entries needs a 4-reference host walk plus 1 read of the entry (2 × 5 = 10), then the final guest-physical address needs one more host walk (4): 10 + 4 = 14.' },
        { type: 'heading', text: 'Sharing memory among many VMs' },
        { type: 'definitions', title: 'Memory techniques for VMs', items: [
          { term: 'Overcommitment', html: 'Promise VMs more memory in total than the host has, betting that they won\'t all use their full amount at once (the same bet as demand paging).' },
          { term: 'Ballooning', html: 'A small driver inside the guest "inflates" by allocating memory, so the guest OS frees or pages out its own least-useful pages. The hypervisor then reclaims that memory. The guest picks what to give up, because it knows better than the hypervisor which of its pages matter.' },
          { term: 'Page sharing / deduplication', html: 'Many VMs run the same OS, so many pages are identical. The hypervisor keeps one copy, marked copy-on-write (exactly like <code>fork</code>). In Linux/KVM this is <b>KSM</b> (kernel samepage merging).' },
        ] },
        { type: 'note', title: 'Why ballooning instead of the hypervisor just swapping guest pages?', html: 'The hypervisor sees only guest-physical frames; it has no idea which ones hold the guest kernel\'s hot data and which hold a stale file cache. If it swapped pages out blindly it could pick the guest\'s busiest page. The balloon driver makes the guest feel memory pressure, so the guest\'s own page-replacement policy (which knows its working set) chooses the victims.' },
        { type: 'example', title: 'Worked example 14.3 — Memory overcommitment', intro: 'A host has 256 GB of RAM. The provider places 40 VMs on it, each promised 8 GB.', steps: [
          'Promised: 40 × 8 = 320 GB. Overcommit ratio = 320 / 256 = <b>1.25</b>.',
          'Measurements show each VM actually uses about 5 GB on average: 40 × 5 = 200 GB, which fits in 256 GB.',
          'Page sharing removes duplicates worth 15% of used memory: 200 × 0.85 = <b>170 GB</b>, leaving <b>86 GB</b> of headroom.',
          'The risk: if many VMs spike toward their full 8 GB at once, demand exceeds 256 GB. The hypervisor must balloon, swap to disk (thrashing), or migrate VMs to other hosts.',
        ] },
        { type: 'heading', text: 'Virtualizing I/O, and moving running VMs' },
        { type: 'definitions', title: 'I/O virtualization and live migration', items: [
          { term: 'Emulated devices', html: 'The hypervisor pretends to be a common, real device (an old network card), so any guest driver works. It\'s compatible but slow, because every device access traps.' },
          { term: 'Paravirtual devices (virtio)', html: 'The guest uses a driver that knows it\'s in a VM and talks to the hypervisor through shared memory rings. That\'s much faster: many requests are batched into the ring with few traps.' },
          { term: 'Device passthrough (SR-IOV)', html: 'A VM gets direct access to hardware (with SR-IOV, one physical network card presents many virtual ones). Fastest, but harder to share and migrate, because the device state lives in hardware the hypervisor does not control.' },
          { term: 'Live migration', html: 'Move a running VM to another host with almost no downtime. Copy memory pages while the VM keeps running, re-copy the pages it dirtied, repeat until few remain, then pause briefly to copy the last pages and the CPU state, and resume on the new host.' },
        ] },
        { type: 'check', question: 'During live migration, why does the hypervisor copy memory in several rounds instead of pausing the VM and copying everything once?', choices: [
          { text: 'To keep the pause (downtime) short: only the few pages dirtied in the last round must be copied while the VM is stopped.', correct: true, why: 'The bulk of memory is copied while the VM keeps running. Each round re-sends only pages changed since the previous round, so the final stop-and-copy is small.' },
          { text: 'Because a VM\'s memory cannot be read while it is paused.', correct: false, why: 'Paused memory is perfectly readable; that is exactly what the final round does. The rounds exist to avoid a long pause.' },
          { text: 'Because each round compresses the pages further.', correct: false, why: 'Compression is not the mechanism described. Rounds re-copy dirtied pages.' },
          { text: 'To give the guest OS time to balloon its memory to zero.', correct: false, why: 'Ballooning reclaims memory from a guest; it is not part of copying a running VM to a new host.' },
        ] },
      ],
    },
    {
      id: 'ch14-containers',
      number: '14.3',
      title: 'Containers: lighter-weight isolation',
      blocks: [
        { type: 'keyIdea', title: 'Containers', html: `<p>A <b>container</b> is a group of ordinary processes that the host OS kernel isolates so they believe they have the machine to themselves. Unlike a VM, there's <b>no guest OS</b>: every container shares the host's kernel. On Linux, containers are built from two kernel features:</p>
<ul>
<li><b>Namespaces</b> control what a process can <b>see</b>. Each container gets its own PID namespace (its first process is PID 1), network namespace (its own interfaces and ports), mount namespace (its own file-system tree), UTS (hostname), IPC and user namespaces.</li>
<li><b>Control groups (cgroups)</b> control what a process can <b>use</b>: limits and accounting for CPU time, memory, disk I/O and number of processes.</li>
</ul>` },
        { type: 'p', html: '<b>Docker</b> (2013) made containers easy to build and ship as <b>images</b> (a packaged file tree of the app plus its libraries, built from read-only layers that many containers can share). <b>Kubernetes</b> (2014) orchestrates them: it decides which machine runs each container, restarts failed ones, and scales them up and down, like an OS scheduler for a whole cluster.' },
        { type: 'figure', html: `<div class="diagram stack">
<div class="cell">Container A <small>app + libraries</small></div>
<div class="cell">Container B <small>app + libraries</small></div>
<div class="cell accent">One shared host kernel <small>namespaces (what each sees) + cgroups (what each uses)</small></div>
<div class="cell muted">Hardware</div>
</div>`, caption: 'Containers are isolated groups of processes on one kernel. There is no hypervisor and no guest kernel in between.' },
        { type: 'table', caption: 'Virtual machine vs container', headers: ['', 'Virtual machine', 'Container'], rows: [
          ['What is virtualized', 'The hardware', 'The OS (its view of processes, files, network)'],
          ['Kernel', 'Each VM has its own guest kernel', 'All share the host kernel'],
          ['Start-up time', 'Seconds to minutes (boots an OS)', 'Often under a second (starts a process)'],
          ['Size', 'Gigabytes (a whole OS)', 'Megabytes (app plus libraries)'],
          ['Isolation', 'Strong: separated by the hypervisor', 'Weaker: a kernel bug can affect all containers'],
          ['Can run a different OS?', 'Yes (Windows VM on a Linux host)', 'No: a Linux container needs a Linux kernel'],
        ] },
        { type: 'note', title: 'Why is container isolation weaker?', html: 'Every container makes system calls into the same kernel. That kernel exposes hundreds of system calls, and a bug in any of them can let a process escape its namespaces and reach other containers. A VM\'s guest talks to a much narrower interface (the virtual hardware the hypervisor exposes), so the attack surface between tenants is smaller. This is why clouds often run untrusted containers inside lightweight VMs (for example AWS Firecracker microVMs) to get both fast start-up and strong isolation.' },
        { type: 'check', question: 'You want to stop a container from using more than 2 GB of RAM. Which kernel feature does that?', choices: [
          { text: 'A mount namespace', correct: false, why: 'Namespaces control what a process can <em>see</em> (here, its file-system tree), not how much it can use.' },
          { text: 'A PID namespace', correct: false, why: 'A PID namespace gives the container its own process-ID numbering; it sets no resource limits.' },
          { text: 'A cgroup memory limit', correct: true, why: 'Control groups limit and account for what a process can <em>use</em>: CPU, memory, disk I/O, number of processes.' },
          { text: 'A guest kernel configured with 2 GB', correct: false, why: 'Containers have no guest kernel. That would be a VM.' },
        ] },
        { type: 'mistakes', title: 'Common mistakes', items: [
          'Saying a container "is a small VM." A container has no guest kernel. Its processes run directly on the host kernel and show up in the host\'s process list.',
          'Mixing up Type 1 and Type 2. The test is what the hypervisor runs on: bare hardware (Type 1) or a host OS (Type 2).',
          'Thinking "serverless" means there are no servers. There are servers; you just never see or manage them.',
          'Thinking trap-and-emulate means the guest runs slowly all the time. Ordinary instructions run directly on the CPU at full speed. Only sensitive ones trap.',
          'Confusing namespaces (what a process can see) with cgroups (what it can use).',
        ] },
      ],
    },
    {
      id: 'ch14-cloud-scale',
      number: '14.4',
      title: 'OS ideas at cloud scale',
      blocks: [
        { type: 'definitions', title: 'Familiar OS ideas, bigger scale', items: [
          { term: 'Scheduling, twice', html: 'The hypervisor schedules virtual CPUs (<b>vCPUs</b>) onto physical cores, and each guest OS schedules its threads onto its vCPUs. If the host is busy, a guest\'s vCPU may be waiting even though the guest thinks it\'s running. Linux reports this as <b>steal time</b> (<code>st</code> in <code>top</code>).' },
          { term: 'Isolation and protection', html: 'Protection becomes the core business requirement: tenants who don\'t trust each other share the same hardware.' },
          { term: 'Elasticity and autoscaling', html: 'Add instances when load rises and remove them when it falls, driven by metrics such as CPU utilization.' },
          { term: 'Availability through redundancy', html: 'Run copies on separate machines, so one failure doesn\'t take the service down. Providers state availability in "nines" in their <b>SLA</b> (service-level agreement).' },
        ] },
        { type: 'example', title: 'Worked example 14.4 — Autoscaling vs provisioning for the peak', intro: 'A web service needs 2 servers for 6 hours a day, 6 servers for 12 hours, and 10 servers for 6 hours (peak). Each server costs $0.10 per hour.', steps: [
          'Fixed, sized for the peak: 10 servers × 24 h = 240 server-hours = <b>$24.00/day</b>.',
          'Autoscaling: 6 × 2 + 12 × 6 + 6 × 10 = 12 + 72 + 60 = 144 server-hours = <b>$14.40/day</b>.',
          'Savings: (240 − 144) / 240 = <b>40%</b>. That is elasticity plus measured service in one number.',
        ] },
        { type: 'example', title: 'Worked example 14.5 — What "nines" mean', steps: [
          'A year has 365 × 24 = 8,760 hours. At 99.9% availability, allowed downtime = 0.001 × 8,760 = <b>8.76 hours/year</b>.',
          'At 99.99%: 0.0001 × 8,760 h = 0.876 h = <b>52.56 minutes/year</b>.',
          'Redundancy: two independent replicas, each available 99% of the time. The service is down only if both are down: 0.01 × 0.01 = 0.0001, so availability = 1 − 0.0001 = <b>99.99%</b>. Two "two-nines" machines give four nines, if their failures really are independent (different power, racks, or zones).',
        ], conclusion: 'General rule for k independent replicas, each with unavailability u: service availability = 1 − u<sup>k</sup>.' },
        { type: 'check', question: 'Two replicas, each 99% available, run in the <b>same rack on the same power feed</b>. Why might the service be far below the 99.99% the formula predicts?', choices: [
          { text: 'Their failures are not independent: one power or rack failure takes both down at once.', correct: true, why: 'Multiplying unavailabilities (0.01 × 0.01) assumes independent failures. A shared power feed is a common cause that fails both together, so the real downtime is closer to that of a single shared component.' },
          { text: 'Because availability is added, not multiplied: 99% + 99%.', correct: false, why: 'Availabilities are not added (that would exceed 100%). It is the probabilities of being <em>down</em> that multiply, when failures are independent.' },
          { text: 'Because two replicas always halve the availability.', correct: false, why: 'Adding a replica can only help (it gives another chance to be up); the issue is correlated failures, not the count.' },
          { text: 'Because steal time on the shared host lowers availability.', correct: false, why: 'Steal time slows a guest but does not make it unavailable. The issue is the shared point of failure.' },
        ] },
        { type: 'reveal', prompt: 'A guest\'s <code>top</code> shows 30% <code>st</code>. Its own run queue looks short. What is happening?', answer: 'The <b>host</b> is busy: for 30% of the time the guest\'s vCPU wanted to run but the hypervisor had given the physical core to another VM. The guest\'s scheduler cannot see or fix this; it is the second level of scheduling (vCPUs onto physical cores). The remedy is on the host side (fewer VMs per core, a larger instance, or migrating the VM).' },
      ],
    },
  ],
  checkYourself: [
    { q: 'Name NIST\'s five essential characteristics of cloud computing.', a: 'On-demand self-service, broad network access, resource pooling, rapid elasticity, measured service.' },
    { q: 'In IaaS, who manages the guest operating system?', a: 'The customer. The provider manages only the hardware, the hypervisor and the data center.' },
    { q: 'What must be true of a CPU\'s instructions for classic trap-and-emulate to work?', a: 'Every sensitive instruction (one that reads or changes machine state) must also be privileged, so that it traps when the guest runs it in user mode.' },
    { q: 'Which two Linux kernel features are containers built from, and what does each control?', a: 'Namespaces control what a process can see (its own PIDs, network, file tree, hostname). Cgroups control what it can use (limits on CPU, memory, I/O).' },
  ],
  quiz: [
    { id: 'ch14-q1', question: 'With nested paging, a guest uses 2-level page tables and the host uses 4-level page tables. What is the worst-case number of memory references to translate one address after a TLB miss?', choices: [
      { text: '6', correct: false, why: 'That just adds the levels (2 + 4). It forgets that every guest page-table entry sits at a guest-physical address that needs its own host walk.' },
      { text: '8', correct: false, why: '2 × 4 counts only the host walks for the guest entries; it misses the reads of the guest entries themselves and the final host walk for the data address.' },
      { text: '14', correct: true, why: 'n·m + n + m = 2·4 + 2 + 4 = 14: each of 2 guest entries costs 4 host reads + 1 entry read (10), plus a final 4-read host walk for the data\'s guest-physical address.' },
      { text: '24', correct: false, why: '24 is the answer for a 4-level guest on a 4-level host (Worked example 14.2).' },
    ] },
    { id: 'ch14-q2', question: 'On an old x86 CPU, a guest kernel executes a sensitive instruction that is <em>not</em> privileged. Under pure trap-and-emulate, what happens?', choices: [
      { text: 'It runs in user mode without trapping and silently behaves differently, so the hypervisor never gets to emulate it.', correct: true, why: 'That is exactly the Popek–Goldberg violation on older x86: no trap means the hypervisor cannot fake the instruction\'s effect, so the guest misbehaves. Binary translation, paravirtualization and VT-x/AMD-V were the fixes.' },
      { text: 'It traps to the hypervisor like any other privileged instruction.', correct: false, why: 'Only privileged instructions trap in user mode. The problem is precisely that these sensitive ones were not privileged.' },
      { text: 'The CPU crashes the whole host.', correct: false, why: 'Nothing crashes; the instruction just does the "user-mode" version of its job, which is wrong for a kernel. The failure is silent.' },
      { text: 'The guest is automatically switched to paravirtualized mode.', correct: false, why: 'Paravirtualization requires modifying the guest OS in advance; it is not an automatic fallback.' },
    ] },
    { id: 'ch14-q3', question: 'Why does ballooning let the <em>guest</em> choose which pages to give up?', choices: [
      { text: 'Because the hypervisor is not allowed to write to guest memory.', correct: false, why: 'The hypervisor controls all guest memory (it owns the guest-physical → host-physical mapping). The reason is knowledge, not permission.' },
      { text: 'Because the guest knows which of its pages matter (its working set); the hypervisor sees only anonymous frames.', correct: true, why: 'Inflating the balloon creates memory pressure inside the guest, so the guest\'s own replacement policy frees its least-useful pages. The hypervisor then reclaims those frames.' },
      { text: 'Because ballooning deduplicates identical pages across VMs.', correct: false, why: 'That is page sharing (KSM), a different technique.' },
      { text: 'Because the guest can then disable interrupts safely.', correct: false, why: 'Unrelated: interrupt handling is a CPU-virtualization issue, not memory reclamation.' },
    ] },
    { id: 'ch14-q4', question: 'A host has 160 GB of RAM and runs 50 VMs, each promised 4 GB. What is the overcommit ratio?', choices: [
      { text: '0.8', correct: false, why: 'That is 160 / 200, the inverse. The ratio is promised memory divided by physical memory.' },
      { text: '1.25', correct: true, why: 'Promised 50 × 4 = 200 GB; 200 / 160 = 1.25.' },
      { text: '3.2', correct: false, why: '160 / 50 is the physical memory per VM (3.2 GB), not the overcommit ratio.' },
      { text: '40', correct: false, why: '200 − 160 = 40 GB is the amount overpromised, not a ratio.' },
    ] },
    { id: 'ch14-q5', question: 'A customer wants to run a Windows-only application on a cloud whose hosts all run Linux. Which works?', choices: [
      { text: 'A Docker container on the Linux host', correct: false, why: 'Containers share the host\'s kernel; a Linux kernel cannot run a Windows program natively.' },
      { text: 'A cgroup with a Windows namespace', correct: false, why: 'There is no "Windows namespace": namespaces only partition what processes see of the same (Linux) kernel.' },
      { text: 'A Windows VM on a hypervisor', correct: true, why: 'A VM virtualizes the hardware and brings its own guest kernel, so it can run a different OS than the host.' },
      { text: 'Nothing: the cloud can run only Linux.', correct: false, why: 'A hypervisor can host guests of any OS that runs on the virtual hardware.' },
    ] },
    { id: 'ch14-q6', question: 'An SLA promises 99.99% availability. How much downtime is that per (365-day) year?', choices: [
      { text: '8.76 hours', correct: false, why: 'That is 99.9% (three nines): 0.001 × 8,760 h.' },
      { text: '87.6 hours', correct: false, why: 'That would be 99% availability: 0.01 × 8,760 h.' },
      { text: '5.26 minutes', correct: false, why: 'That is about five nines (99.999%).' },
      { text: '52.56 minutes', correct: true, why: '0.0001 × 8,760 h = 0.876 h = 52.56 minutes.' },
    ] },
    { id: 'ch14-q7', question: 'Two independent replicas are each 99.9% available. What is the availability of a service that is up whenever at least one replica is up?', choices: [
      { text: '99.8%', correct: false, why: 'That multiplies the availabilities, which is the formula for needing <em>both</em> up (a series system), not either.' },
      { text: '99.9999%', correct: true, why: 'Down only if both are down: 0.001 × 0.001 = 0.000001, so availability = 1 − 0.000001 = 99.9999%.' },
      { text: '99.95%', correct: false, why: 'Averages do not apply. Redundancy multiplies the probabilities of being down.' },
      { text: '99.9%', correct: false, why: 'That ignores the second replica, which covers almost all the time the first is down.' },
    ] },
    { id: 'ch14-q8', question: 'A Linux guest shows a high value in the <code>st</code> column of <code>top</code>. What does it mean?', choices: [
      { text: 'The guest is swapping heavily.', correct: false, why: 'Swapping shows up as page-fault and I/O-wait activity, not steal time.' },
      { text: 'Another tenant is stealing data from the guest\'s memory.', correct: false, why: '"Steal" here is about CPU time, not a security breach.' },
      { text: 'The guest\'s scheduler has too many runnable threads.', correct: false, why: 'A long run queue inside the guest shows up as load, not steal. Steal is time taken by the level below the guest.' },
      { text: 'Its vCPUs wanted to run but the hypervisor was running something else on the physical cores.', correct: true, why: 'Steal time is the cost of the second level of scheduling: vCPUs waiting for physical cores while the guest thinks they are running.' },
    ] },
    { id: 'ch14-q9', question: 'Why do clouds commonly use hardware-assisted virtualization (Intel VT-x, AMD-V) today?', choices: [
      { text: 'It gives the CPU a mode for running guests, so unmodified guest OSes run and trap cleanly.', correct: true, why: 'Hardware assistance closes the old x86 gap (sensitive but unprivileged instructions) without rewriting code on the fly or modifying the guest.' },
      { text: 'It removes the need for a hypervisor.', correct: false, why: 'A hypervisor is still needed to create VMs and handle the traps; the hardware just makes trapping clean.' },
      { text: 'It makes containers able to run a different kernel.', correct: false, why: 'Containers share the host kernel regardless of CPU features.' },
      { text: 'It eliminates TLB misses.', correct: false, why: 'TLB misses still happen and, with nested paging, are more expensive than without virtualization.' },
    ] },
    { id: 'ch14-q10', question: 'Load needs 3 servers for 12 hours and 9 servers for 12 hours each day. Compared with provisioning for the peak, what fraction does autoscaling save?', choices: [
      { text: '25%', correct: false, why: 'Check the arithmetic: peak = 9 × 24 = 216 server-hours; autoscaled = 3 × 12 + 9 × 12 = 144.' },
      { text: '50%', correct: false, why: 'That would require using half the peak capacity on average. Average use here is (3 + 9)/2 = 6 of 9 servers.' },
      { text: 'About 33%', correct: true, why: '(216 − 144) / 216 = 72 / 216 = 1/3 ≈ 33.3%.' },
      { text: '66%', correct: false, why: '144 / 216 ≈ 66.7% is the fraction you still pay, not the fraction saved.' },
    ] },
    { id: 'ch14-q11', question: 'Why is a paravirtual (virtio) network device faster than an emulated one?', choices: [
      { text: 'Because it gives the VM exclusive ownership of the physical card.', correct: false, why: 'That describes device passthrough (SR-IOV), not virtio.' },
      { text: 'Because the guest driver knows it is in a VM and exchanges requests through shared-memory rings instead of trapping on every device-register access.', correct: true, why: 'An emulated device traps on every access to its fake registers. Virtio batches work through shared rings, so far fewer traps are needed.' },
      { text: 'Because it uses binary translation.', correct: false, why: 'Binary translation is a CPU-virtualization technique, not an I/O one.' },
      { text: 'Because emulated devices are always disabled in clouds.', correct: false, why: 'Emulated devices are still used for compatibility; they are just slower.' },
    ] },
    { id: 'ch14-q12', question: 'Which statement about a container\'s processes is true?', choices: [
      { text: 'They run inside a small guest kernel.', correct: false, why: 'Containers have no guest kernel; that is a VM.' },
      { text: 'They are invisible to the host.', correct: false, why: 'Namespaces hide the host from the container, not the other way around.' },
      { text: 'They run on the host kernel and appear in the host\'s process list (with different PIDs).', correct: true, why: 'Container processes are ordinary host processes. Inside its PID namespace a container\'s first process sees itself as PID 1, but the host sees it under a normal PID.' },
      { text: 'They can only be started by Kubernetes.', correct: false, why: 'Kubernetes orchestrates containers across machines, but a container is just isolated processes; tools such as Docker start them on one host.' },
    ] },
  ],
  practice: [
    { id: 'ch14-p1', level: 'Easy', prompt: 'Classify each as IaaS, PaaS, SaaS or FaaS: (a) Amazon EC2, (b) Microsoft 365, (c) Heroku, (d) AWS Lambda, (e) Azure Virtual Machines, (f) Google Docs.', answer: '(a) IaaS. (b) SaaS. (c) PaaS. (d) FaaS / serverless. (e) IaaS. (f) SaaS.' },
    { id: 'ch14-p2', level: 'Easy', prompt: 'You run VirtualBox on your laptop to try Ubuntu. A data center runs VMware ESXi directly on its servers. Which is Type 1 and which is Type 2? Explain.', answer: 'VirtualBox is <b>Type 2</b>: it runs as an application on your laptop\'s host OS (Windows or macOS). ESXi is <b>Type 1</b>: it is installed directly on the server hardware with no host OS underneath, which gives better performance and isolation for data centers.' },
    { id: 'ch14-p3', level: 'Medium', prompt: 'A guest OS running under a trap-and-emulate hypervisor executes the instruction that disables interrupts. Describe step by step what happens, and why the hypervisor can\'t simply let the instruction run.', answer: `<ol>
<li>The guest kernel is actually running in user mode.</li>
<li>Disabling interrupts is a privileged instruction, so executing it in user mode causes a trap into the hypervisor.</li>
<li>The hypervisor looks up which VM trapped and records "interrupts disabled" in that VM's virtual CPU state. It then delays delivering virtual interrupts to that VM.</li>
<li>It advances the guest's instruction pointer past the instruction and resumes the guest.</li>
</ol>
It can't let the instruction run for real because that would disable interrupts for the <b>whole physical machine</b>, including every other VM and the hypervisor itself (the timer interrupt it needs to schedule VMs). One guest could freeze everyone.` },
    { id: 'ch14-p4', level: 'Medium', prompt: 'A host has 128 GB of RAM and runs 24 VMs, each promised 6 GB. (a) What is the overcommit ratio? (b) If each VM uses 4 GB on average, does it fit? (c) Name two things the hypervisor can do if demand suddenly exceeds physical memory.', answer: '(a) Promised 24 × 6 = 144 GB, so the ratio = 144 / 128 = <b>1.125</b>.<br>(b) Average use 24 × 4 = 96 GB &lt; 128 GB, so <b>yes</b>, with 32 GB of headroom.<br>(c) Any two of: <b>ballooning</b> (make guests give up their least-useful pages); <b>page sharing</b> (merge identical pages, copy-on-write); <b>swapping</b> guest memory to disk (risking thrashing); <b>live-migrating</b> some VMs to a less-loaded host.' },
    { id: 'ch14-p5', level: 'Medium', prompt: 'A guest uses 3-level page tables and the host uses 4-level page tables, with nested paging. What is the worst-case number of memory references to translate one address after a TLB miss? Show the formula.', answer: 'With n = 3 (guest) and m = 4 (host): n·m + n + m = 12 + 3 + 4 = <b>19</b> references.<br>Reasoning: each of the 3 guest page-table entries needs a 4-reference host walk plus 1 read of the entry (3 × 5 = 15), then the final guest-physical address needs one more host walk (4): 15 + 4 = 19. Equivalently (n + 1)(m + 1) − 1 = 4 × 5 − 1 = 19.' },
    { id: 'ch14-p6', level: 'Medium', prompt: 'An SLA promises 99.95% availability. How many minutes of downtime is that in a 30-day month? A service runs three independent replicas, each 98% available. What is the service\'s availability?', answer: 'A 30-day month has 30 × 24 × 60 = 43,200 minutes. Downtime allowed = 0.0005 × 43,200 = <b>21.6 minutes</b>.<br>Three replicas: the service is down only if all three are down: 0.02³ = 0.000008. Availability = 1 − 0.000008 = <b>99.9992%</b> (assuming independent failures).' },
    { id: 'ch14-p7', level: 'Medium', prompt: 'Load needs 4 servers for 8 hours, 12 servers for 10 hours and 8 servers for 6 hours each day, at $0.20 per server-hour. Compare the daily cost of provisioning for the peak with autoscaling, and give the percentage saved.', answer: 'Peak = 12 servers. Provision for peak: 12 × 24 = 288 server-hours × $0.20 = <b>$57.60/day</b>.<br>Autoscaling: 4 × 8 + 12 × 10 + 8 × 6 = 32 + 120 + 48 = 200 server-hours × $0.20 = <b>$40.00/day</b>.<br>Saved: (288 − 200) / 288 ≈ <b>30.6%</b>.' },
    { id: 'ch14-p8', level: 'Exam', prompt: 'For each scenario, choose a VM or a container and justify it: (a) running a Windows-only legacy app on Linux servers; (b) deploying 200 copies of a small web service that must start in under a second; (c) hosting code from untrusted customers who might try to attack each other.', answer: '(a) <b>VM</b>: a container shares the host\'s Linux kernel and cannot run a Windows program natively; a Windows VM brings its own kernel.<br>(b) <b>Containers</b>: they start in well under a second (a process start, not an OS boot) and each copy is small, so 200 copies are cheap.<br>(c) <b>VMs</b>: hypervisor isolation is stronger than a shared kernel, where one kernel bug could let a container escape and attack others. (Clouds often run untrusted containers inside lightweight VMs, such as AWS Firecracker microVMs, to get both benefits.)' },
    { id: 'ch14-p9', level: 'Exam', prompt: 'Explain how the following OS concepts from earlier chapters reappear in cloud computing: (a) copy-on-write, (b) the user/kernel mode boundary, (c) demand paging, (d) CPU scheduling.', answer: '(a) <b>Copy-on-write:</b> <code>fork</code> shares pages until one side writes; hypervisors use the same trick to share identical pages across VMs (KSM), and container images share read-only layers.<br>(b) <b>User/kernel boundary:</b> trap-and-emulate runs the guest kernel in user mode so its privileged instructions trap to the hypervisor, the same mechanism as a system call.<br>(c) <b>Demand paging:</b> memory overcommitment bets that VMs won\'t touch all their promised memory, just as demand paging bets that a process won\'t touch all its pages; ballooning and swapping are the "page replacement" when the bet fails.<br>(d) <b>CPU scheduling:</b> the hypervisor schedules vCPUs onto physical cores (steal time is the waiting), and Kubernetes schedules containers onto machines, which is CPU scheduling at the scale of a cluster.' },
  ],
};
