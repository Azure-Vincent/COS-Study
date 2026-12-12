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
  summary: 'Renting computers over the network: the service models, hypervisors, two-level address translation, containers, and the OS ideas you already know, blown up to data-center scale.',
  bigIdea: `<p>Cloud computing just means <b>renting computing power over the internet</b> instead of owning the machines yourself. You ask for "a server with 4 CPUs and 16 GB of RAM," and a few seconds later it's yours. When you're done, you hand it back and the bill stops. It works a lot like electricity: you don't build a power plant, you plug in and pay for what you use.</p>
<p>The thing that makes all this possible is an operating-systems idea you've already met: <b>virtualization</b>. An OS gives each process the illusion that it has its own CPU and its own memory. A cloud provider takes that one level further and gives each customer the illusion of an <em>entire computer</em>. Pretty much everything in this chapter is an OS concept you know (scheduling, address translation, protection, isolation), just applied at a much bigger scale.</p>`,
  objectives: [
    'Name NIST\'s five essential characteristics of cloud computing, and pick the right service model (IaaS, PaaS, SaaS, FaaS) for a given scenario.',
    'Tell Type 1 and Type 2 hypervisors apart, and explain how trap-and-emulate virtualizes a CPU, including the Popek and Goldberg condition.',
    'Count the memory references a nested-paging TLB miss costs, and reason about overcommitment, ballooning and page sharing.',
    'Explain how containers differ from VMs, and what namespaces and cgroups each control.',
    'Work out autoscaling savings and availability ("nines"), both with and without redundancy.',
  ],
  sections: [
    {
      id: 'ch14-what-is-cloud',
      number: '14.1',
      title: 'What "the cloud" is',
      blocks: [
        { type: 'keyIdea', title: 'NIST\'s definition: five essential characteristics', html: `<p>The official definition comes from the U.S. National Institute of Standards and Technology (NIST, Special Publication 800-145). They define cloud computing by five characteristics:</p>
<ol>
<li><b>On-demand self-service:</b> you grab resources yourself, through a website or an API, without having to call anybody.</li>
<li><b>Broad network access:</b> you reach them over the network, from any device.</li>
<li><b>Resource pooling:</b> lots of customers share the provider's hardware (<b>multi-tenancy</b>), and you don't know or care which physical machine you're actually on.</li>
<li><b>Rapid elasticity:</b> you can grow or shrink fast, often automatically.</li>
<li><b>Measured service:</b> your usage gets metered and you pay for what you use (per second, per GB, per request).</li>
</ol>` },
        { type: 'note', title: 'Why these five, and not just "it runs on someone else\'s computer"?', html: `Renting a server in a colocation rack is technically "someone else's computer," but it isn't cloud. You have to call a salesperson (no self-service), you pay monthly whether you use it or not (not measured), and getting a second one takes weeks (not elastic). It's all five characteristics together that make the cloud behave like a utility. Resource pooling is what makes the money work: lots of tenants share the hardware and they rarely all peak at the same time, so the provider can keep its machines busy and charge each customer only for their share.` },
        { type: 'heading', text: 'Service models: how much does the provider manage for you?' },
        { type: 'table', caption: 'The service models, going from the most control you keep (IaaS) to the least (SaaS), plus FaaS', headers: ['Model', 'You get', 'You manage', 'Provider manages', 'Examples'], rows: [
          ['<b>IaaS</b> (Infrastructure as a Service)', 'Virtual machines, storage, networks', 'OS, runtime, your app, your data', 'Physical hardware, hypervisor, data center', 'Amazon EC2, Azure Virtual Machines, Google Compute Engine'],
          ['<b>PaaS</b> (Platform as a Service)', 'A place to deploy your code', 'Your app and data', 'Everything below: OS, runtime, scaling', 'Google App Engine, Heroku, Azure App Service'],
          ['<b>SaaS</b> (Software as a Service)', 'A finished application', 'Only your settings and data', 'Everything else', 'Gmail, Microsoft 365, Salesforce'],
          ['<b>FaaS / serverless</b>', 'Functions that run when an event happens', 'Function code only', 'Servers, scaling to zero, starting instances', 'AWS Lambda, Azure Functions, Google Cloud Functions'],
        ] },
        { type: 'p', html: `Here's an easy way to remember it: as you go down from IaaS to SaaS, <b>you manage less and you control less</b>. Each step hands one more layer of the software stack (hardware → OS → runtime → application) over to the provider. FaaS lands between PaaS and SaaS. You still write code, but only small functions that fire on events, and the provider even decides when instances exist. ("Scaling to zero" means that while no events are coming in, no instance runs and you pay nothing.)` },
        { type: 'definitions', title: 'Deployment models (also from NIST)', items: [
          { term: 'Public cloud', html: 'A shared provider like AWS that lots of unrelated customers use.' },
          { term: 'Private cloud', html: 'Cloud infrastructure run for just one organization (its own).' },
          { term: 'Hybrid cloud', html: 'A mix of public and private clouds hooked up together.' },
          { term: 'Community cloud', html: 'Shared by organizations that have the same needs (say, several agencies that all follow the same compliance rules).' },
        ] },
        { type: 'example', title: 'Worked example 14.1: Picking a service model', intro: 'Ask yourself the same question every time: <b>what\'s the lowest layer the customer needs to control?</b> Then pick the model that hands over everything below that layer.', steps: [
          'A student team wants to run a website without ever touching servers or the OS. They hand over code and that\'s it → <b>PaaS</b>.',
          'A lab needs a Linux machine where it can install a custom kernel module. That means it needs control of the OS → <b>IaaS</b>. (PaaS won\'t let you anywhere near the kernel.)',
          'The university wants email for all its students. It just wants the finished app → <b>SaaS</b>.',
          'You need to resize every photo uploaded to a storage bucket, a few hundred times a day. That\'s short bursts triggered by events, with nothing happening the rest of the time → <b>FaaS</b>. You only pay for the seconds each resize actually runs.',
        ] },
        { type: 'check', question: 'A company wants to run its own database tuning scripts that tweak Linux kernel parameters (<code>sysctl</code>) on the database server. What\'s the highest-level service model that still works?', choices: [
          { text: 'IaaS', correct: true, why: 'Right. Changing kernel parameters means you control the OS, and IaaS is the only model where the customer manages the OS. Every model above it hands the OS to the provider.' },
          { text: 'PaaS', correct: false, why: 'Not quite. In PaaS the provider runs the OS and the runtime. You only deploy application code, so you can\'t change kernel settings.' },
          { text: 'FaaS', correct: false, why: 'Nope. FaaS gives you even less control than PaaS: you hand over a function, and the provider owns the servers and their OS.' },
          { text: 'SaaS', correct: false, why: 'No. SaaS gives you a finished application. You only control its settings and your data, which is nowhere near the kernel.' },
        ] },
      ],
    },
    {
      id: 'ch14-virtualization',
      number: '14.2',
      title: 'Virtualization: the OS idea underneath the cloud',
      blocks: [
        { type: 'definitions', title: 'Definitions', items: [
          { term: 'Virtual machine (VM)', html: 'A software imitation of a whole computer (CPU, memory, disks, network card) that runs a full <b>guest OS</b>.' },
          { term: 'Hypervisor (virtual machine monitor, VMM)', html: 'The software layer that creates VMs and splits the real hardware among them, the same way an OS splits the CPU among processes. The machine it runs on is called the <b>host</b>.' },
          { term: 'Type 1 (bare-metal) hypervisor', html: 'Runs straight on the hardware, with no host OS underneath it. This is what data centers use. Examples: VMware ESXi, Xen, Microsoft Hyper-V, and KVM (which turns the Linux kernel itself into a hypervisor).' },
          { term: 'Type 2 (hosted) hypervisor', html: 'Runs as a regular application on top of a normal OS. This is what you\'d use on a laptop. Examples: VirtualBox, VMware Workstation, Parallels.' },
        ] },
        { type: 'figure', html: hypervisorSvg, caption: 'A Type 1 hypervisor sits right on the hardware. A Type 2 hypervisor is just an app running on a host OS, sitting next to the host\'s other apps.' },
        { type: 'note', title: 'Why data centers go with Type 1', html: 'There\'s no host OS in the way, so a Type 1 hypervisor controls the hardware directly. That means fewer layers to cross on every trap (better performance) and a much smaller trusted code base sitting between tenants (better isolation). Type 2 is handy on a laptop because you keep your normal OS and apps, but every VM then depends on that host OS and has to compete with its other programs.' },
        { type: 'heading', text: 'How do you virtualize a CPU? Trap-and-emulate' },
        { type: 'p', html: 'The guest OS was written to run in kernel mode, so it\'s going to try to run <b>privileged instructions</b> (disable interrupts, load a new page table). The hypervisor can\'t allow that, or one guest could take over the whole machine. The classic fix, <b>trap-and-emulate</b>, reuses the user/kernel mode split you already know:' },
        { type: 'list', ordered: true, items: [
          'The guest OS really runs in <b>user mode</b>.',
          'When it runs a privileged instruction, the hardware <b>traps</b> to the hypervisor, exactly like a system call traps to the kernel.',
          'The hypervisor <b>emulates</b> what the instruction would have done, but only on that VM\'s virtual state (for example, it notes "interrupts disabled" for that one VM), and then resumes the guest.',
        ] },
        { type: 'keyIdea', title: 'The Popek and Goldberg condition (1974)', html: 'Trap-and-emulate only works if every <b>sensitive</b> instruction (one that reads or changes machine state) is also <b>privileged</b> (it traps in user mode). If some sensitive instruction runs in user mode <em>without</em> trapping, the hypervisor never sees it and can\'t fake its effect. Then the guest ends up seeing or changing the real machine state.' },
        { type: 'p', html: 'Older x86 processors broke that rule. Some sensitive instructions just quietly did something different in user mode instead of trapping. (The classic example: in user mode, <code>POPF</code> simply ignores the interrupt-enable flag instead of trapping, so a guest kernel that tries to disable interrupts that way fails without any warning.) People came up with three fixes:' },
        { type: 'definitions', title: 'Three ways around non-virtualizable x86', items: [
          { term: 'Binary translation', html: '(Early VMware) Scan the guest\'s kernel code and rewrite the problem instructions on the fly into sequences that call the hypervisor.' },
          { term: 'Paravirtualization', html: '(Xen, 2003) Change the guest OS so it calls the hypervisor directly through <b>hypercalls</b> instead of using the problem instructions. It\'s fast, but you need a modified guest.' },
          { term: 'Hardware-assisted virtualization', html: '(Intel VT-x, AMD-V, starting in the mid-2000s) The CPU gets a new mode just for running guests, so they can run unmodified and trap cleanly. This is what most clouds use today.' },
        ] },
        { type: 'note', title: 'Trap-and-emulate isn\'t slow all the time', html: 'Only the sensitive instructions trap. Ordinary instructions (adds, loads, branches, which is most of any program) run directly on the real CPU at full speed. That\'s why a VM can run close to native speed, unlike a full software emulator that has to interpret every single instruction.' },
        { type: 'check', question: 'Why does trap-and-emulate run the guest <em>kernel</em> in user mode instead of kernel mode?', choices: [
          { text: 'So its privileged instructions trap to the hypervisor instead of acting on the real machine.', correct: true, why: 'Yes. Running in user mode is exactly what turns every privileged instruction into a trap. The hypervisor then applies the effect to that VM\'s virtual state only.' },
          { text: 'Because user mode runs ordinary instructions faster than kernel mode.', correct: false, why: 'Nope. Ordinary instructions run at the same speed in either mode. This is about protection, not speed.' },
          { text: 'So the guest kernel can make system calls directly to the hardware.', correct: false, why: 'No. Nothing talks "directly to the hardware" through system calls. User mode is picked precisely so the guest can\'t touch the real hardware state.' },
          { text: 'Because guest operating systems are written to run in user mode.', correct: false, why: 'It\'s the other way around: guest OSes are written to run in kernel mode, and that\'s the whole problem trap-and-emulate is solving.' },
        ] },
        { type: 'heading', text: 'How do you virtualize memory? Two levels of address translation' },
        { type: 'p', html: 'Normally a single page table maps a process\'s virtual addresses to physical addresses. Inside a VM you\'ve got two mappings stacked up:' },
        { type: 'figure', html: `<div class="diagram flow">
<div class="cell">Guest virtual address</div><div class="arrow">guest OS page tables →</div>
<div class="cell warn">Guest "physical" address</div><div class="arrow">hypervisor's tables →</div>
<div class="cell accent">Host physical address</div>
</div>`, caption: 'The guest thinks its "physical" addresses are real memory. The hypervisor quietly adds a second translation to the real (host) physical memory.' },
        { type: 'list', ordered: false, items: [
          '<b>Guest virtual → guest "physical":</b> handled by the guest OS\'s own page tables. The guest thinks this is real memory.',
          '<b>Guest physical → host physical:</b> handled by the hypervisor.',
        ] },
        { type: 'p', html: 'Older systems squashed both into <b>shadow page tables</b> that the hypervisor kept, and it had to update them every time the guest changed its own tables (and each of those changes had to trap). Modern CPUs do both walks in hardware with <b>nested paging</b> (Intel EPT, AMD NPT). That\'s simpler and faster overall, but there\'s a catch: a <b>TLB miss gets a lot more expensive</b>. So the TLB matters even more inside VMs.' },
        { type: 'example', title: 'Worked example 14.2: What a TLB miss costs with nested paging', intro: 'Say the guest and the host both use 4-level page tables. On a TLB miss, how many memory references can it take to translate one address?', steps: [
          'The guest page walk reads 4 guest page-table entries. The catch is that each of those entries sits at a <b>guest-physical</b> address, and that address needs its own full 4-level host walk before you can read it. So that\'s 4 entries × (4 host reads + 1 read of the entry itself) = <b>20</b> references.',
          'The guest walk finishes with a guest-physical address for the data. Translating that takes one more host walk: <b>4</b> references.',
          'Total: 20 + 4 = <b>24</b> memory references, compared with 4 without virtualization. The general formula for an n-level guest and an m-level host is <b>n·m + n + m</b>. Here that\'s 16 + 4 + 4 = 24.',
        ], conclusion: 'That\'s why hypervisors like <b>large pages</b> (fewer levels), and why TLB hit ratios matter even more in the cloud. (You can also write the same count as (n + 1)(m + 1) − 1.)' },
        { type: 'widget', name: 'eat', props: { memoryTime: 100, tlbTime: 0, hitRatio: 0.98, levels: 4 }, caption: 'This calculator models a native (not virtualized) 4-level page table, where a TLB miss costs 4 table reads plus the data access. Drop the hit ratio and watch EAT go up. Now picture each miss costing 24 table reads instead of 4, like with nested paging: a high TLB hit ratio is what keeps VMs fast.' },
        { type: 'reveal', prompt: 'The guest uses 2-level page tables and the host uses 4-level page tables. In the worst case, how many references does it take to translate one address after a TLB miss?', answer: 'n·m + n + m = 2·4 + 2 + 4 = <b>14</b>. Each of the 2 guest entries needs a 4-reference host walk plus 1 read of the entry itself (2 × 5 = 10), and then the final guest-physical address needs one more host walk (4). So 10 + 4 = 14.' },
        { type: 'heading', text: 'Sharing memory among many VMs' },
        { type: 'definitions', title: 'Memory techniques for VMs', items: [
          { term: 'Overcommitment', html: 'Promise the VMs more memory in total than the host actually has, betting they won\'t all use their full amount at once (it\'s the same bet demand paging makes).' },
          { term: 'Ballooning', html: 'A little driver inside the guest "inflates" by allocating memory, which makes the guest OS free up or page out its own least-useful pages. The hypervisor then takes that memory back. The guest gets to pick what it gives up, because it knows way better than the hypervisor which of its pages matter.' },
          { term: 'Page sharing / deduplication', html: 'Lots of VMs run the same OS, so lots of pages are identical. The hypervisor keeps just one copy and marks it copy-on-write (exactly like <code>fork</code>). In Linux/KVM this is called <b>KSM</b> (kernel samepage merging).' },
        ] },
        { type: 'note', title: 'Why balloon instead of having the hypervisor just swap guest pages?', html: 'The hypervisor only sees guest-physical frames. It has no clue which ones hold the guest kernel\'s hot data and which ones hold some stale file cache. If it swapped pages out blindly, it could pick the guest\'s busiest page. The balloon driver makes the guest feel the memory pressure, so the guest\'s own page-replacement policy (which knows its working set) picks the victims.' },
        { type: 'example', title: 'Worked example 14.3: Memory overcommitment', intro: 'A host has 256 GB of RAM. The provider puts 40 VMs on it and promises each one 8 GB.', steps: [
          'Promised: 40 × 8 = 320 GB. Overcommit ratio = 320 / 256 = <b>1.25</b>.',
          'Measurements show each VM really uses about 5 GB on average: 40 × 5 = 200 GB, which fits in 256 GB.',
          'Page sharing gets rid of duplicates worth 15% of the used memory: 200 × 0.85 = <b>170 GB</b>, which leaves <b>86 GB</b> of headroom.',
          'The risk is that if a bunch of VMs spike toward their full 8 GB at the same time, demand goes over 256 GB. Then the hypervisor has to balloon, swap to disk (thrashing), or migrate VMs to other hosts.',
        ] },
        { type: 'heading', text: 'Virtualizing I/O, and moving running VMs' },
        { type: 'definitions', title: 'I/O virtualization and live migration', items: [
          { term: 'Emulated devices', html: 'The hypervisor pretends to be some common, real device (an old network card), so any guest driver just works. It\'s compatible but slow, because every device access traps.' },
          { term: 'Paravirtual devices (virtio)', html: 'The guest uses a driver that knows it\'s in a VM and talks to the hypervisor through shared memory rings. It\'s a lot faster, since lots of requests get batched into the ring with only a few traps.' },
          { term: 'Device passthrough (SR-IOV)', html: 'The VM gets direct access to the hardware (with SR-IOV, one physical network card shows up as many virtual ones). It\'s the fastest option, but it\'s harder to share and migrate, because the device state lives in hardware the hypervisor doesn\'t control.' },
          { term: 'Live migration', html: 'Moving a running VM to another host with almost no downtime. You copy memory pages while the VM keeps running, re-copy the pages it dirtied, and repeat until only a few are left. Then you pause briefly to copy those last pages and the CPU state, and resume on the new host.' },
        ] },
        { type: 'check', question: 'During live migration, why does the hypervisor copy memory over several rounds instead of just pausing the VM and copying everything once?', choices: [
          { text: 'To keep the pause (downtime) short: only the few pages dirtied in the last round have to be copied while the VM is stopped.', correct: true, why: 'Exactly. Most of the memory gets copied while the VM keeps running. Each round only re-sends the pages that changed since the round before, so the final stop-and-copy is small.' },
          { text: 'Because you can\'t read a VM\'s memory while it\'s paused.', correct: false, why: 'Nope, paused memory is perfectly readable. That\'s exactly what the final round does. The rounds are there to avoid a long pause.' },
          { text: 'Because each round compresses the pages a bit more.', correct: false, why: 'No, compression isn\'t the mechanism here. The rounds re-copy dirtied pages.' },
          { text: 'To give the guest OS time to balloon its memory down to zero.', correct: false, why: 'No. Ballooning is for reclaiming memory from a guest. It\'s not part of copying a running VM to a new host.' },
        ] },
      ],
    },
    {
      id: 'ch14-containers',
      number: '14.3',
      title: 'Containers: lighter-weight isolation',
      blocks: [
        { type: 'keyIdea', title: 'Containers', html: `<p>A <b>container</b> is a group of ordinary processes that the host OS kernel walls off, so they think they've got the machine to themselves. Unlike a VM, there's <b>no guest OS</b> here: every container shares the host's kernel. On Linux, containers are built out of two kernel features:</p>
<ul>
<li><b>Namespaces</b> control what a process can <b>see</b>. Each container gets its own PID namespace (its first process is PID 1), its own network namespace (its own interfaces and ports), its own mount namespace (its own file-system tree), plus UTS (hostname), IPC and user namespaces.</li>
<li><b>Control groups (cgroups)</b> control what a process can <b>use</b>: limits and accounting for CPU time, memory, disk I/O and the number of processes.</li>
</ul>` },
        { type: 'p', html: '<b>Docker</b> (2013) made containers easy to build and ship as <b>images</b> (a packaged file tree of the app and its libraries, built from read-only layers that lots of containers can share). <b>Kubernetes</b> (2014) orchestrates them. It decides which machine runs each container, restarts the ones that fail, and scales them up and down, kind of like an OS scheduler for a whole cluster.' },
        { type: 'figure', html: `<div class="diagram stack">
<div class="cell">Container A <small>app + libraries</small></div>
<div class="cell">Container B <small>app + libraries</small></div>
<div class="cell accent">One shared host kernel <small>namespaces (what each sees) + cgroups (what each uses)</small></div>
<div class="cell muted">Hardware</div>
</div>`, caption: 'Containers are just isolated groups of processes on one kernel. There\'s no hypervisor and no guest kernel in between.' },
        { type: 'table', caption: 'Virtual machine vs. container, side by side', headers: ['', 'Virtual machine', 'Container'], rows: [
          ['What is virtualized', 'The hardware', 'The OS (its view of processes, files, network)'],
          ['Kernel', 'Each VM has its own guest kernel', 'All share the host kernel'],
          ['Start-up time', 'Seconds to minutes (boots an OS)', 'Often under a second (starts a process)'],
          ['Size', 'Gigabytes (a whole OS)', 'Megabytes (app plus libraries)'],
          ['Isolation', 'Strong: separated by the hypervisor', 'Weaker: a kernel bug can affect all containers'],
          ['Can run a different OS?', 'Yes (Windows VM on a Linux host)', 'No: a Linux container needs a Linux kernel'],
        ] },
        { type: 'note', title: 'Why is container isolation weaker?', html: 'Every container makes system calls into the same kernel. That kernel exposes hundreds of system calls, and a bug in any one of them can let a process break out of its namespaces and get at other containers. A VM\'s guest talks to a much narrower interface (the virtual hardware the hypervisor exposes), so there\'s less attack surface between tenants. That\'s why clouds often run untrusted containers inside lightweight VMs (AWS Firecracker microVMs, for example): you get fast start-up and strong isolation at the same time.' },
        { type: 'check', question: 'You want to stop a container from using more than 2 GB of RAM. Which kernel feature does that?', choices: [
          { text: 'A mount namespace', correct: false, why: 'Nope. Namespaces control what a process can <em>see</em> (here, its file-system tree), not how much it can use.' },
          { text: 'A PID namespace', correct: false, why: 'No. A PID namespace gives the container its own process-ID numbering. It doesn\'t set any resource limits.' },
          { text: 'A cgroup memory limit', correct: true, why: 'Yes. Control groups limit and keep track of what a process can <em>use</em>: CPU, memory, disk I/O, number of processes.' },
          { text: 'A guest kernel configured with 2 GB', correct: false, why: 'No. Containers don\'t have a guest kernel. That would be a VM.' },
        ] },
        { type: 'mistakes', title: 'Common mistakes', items: [
          'Calling a container "a small VM." A container has no guest kernel. Its processes run right on the host kernel and show up in the host\'s process list.',
          'Mixing up Type 1 and Type 2. The test is what the hypervisor runs on: bare hardware (Type 1) or a host OS (Type 2).',
          'Thinking "serverless" means there aren\'t any servers. There are; you just never see or manage them.',
          'Thinking trap-and-emulate means the guest is slow all the time. Ordinary instructions run directly on the CPU at full speed. Only the sensitive ones trap.',
          'Mixing up namespaces (what a process can see) with cgroups (what it can use).',
        ] },
      ],
    },
    {
      id: 'ch14-cloud-scale',
      number: '14.4',
      title: 'OS ideas at cloud scale',
      blocks: [
        { type: 'definitions', title: 'OS ideas you know, at a bigger scale', items: [
          { term: 'Scheduling, twice', html: 'The hypervisor schedules virtual CPUs (<b>vCPUs</b>) onto physical cores, and then each guest OS schedules its threads onto its vCPUs. If the host is busy, a guest\'s vCPU might be sitting and waiting even though the guest thinks it\'s running. Linux reports that as <b>steal time</b> (<code>st</code> in <code>top</code>).' },
          { term: 'Isolation and protection', html: 'Here protection becomes the core business requirement, since tenants who don\'t trust each other are sharing the same hardware.' },
          { term: 'Elasticity and autoscaling', html: 'Add instances when load goes up and remove them when it drops, based on metrics like CPU utilization.' },
          { term: 'Availability through redundancy', html: 'Run copies on separate machines so that one failure doesn\'t take the whole service down. Providers state availability in "nines" in their <b>SLA</b> (service-level agreement).' },
        ] },
        { type: 'example', title: 'Worked example 14.4: Autoscaling vs. provisioning for the peak', intro: 'A web service needs 2 servers for 6 hours a day, 6 servers for 12 hours, and 10 servers for 6 hours (the peak). Each server costs $0.10 per hour.', steps: [
          'Fixed, sized for the peak: 10 servers × 24 h = 240 server-hours = <b>$24.00/day</b>.',
          'Autoscaling: 6 × 2 + 12 × 6 + 6 × 10 = 12 + 72 + 60 = 144 server-hours = <b>$14.40/day</b>.',
          'Savings: (240 − 144) / 240 = <b>40%</b>. That one number is elasticity plus measured service working together.',
        ] },
        { type: 'example', title: 'Worked example 14.5: What the "nines" actually mean', steps: [
          'A year has 365 × 24 = 8,760 hours. At 99.9% availability, the downtime you\'re allowed is 0.001 × 8,760 = <b>8.76 hours/year</b>.',
          'At 99.99%: 0.0001 × 8,760 h = 0.876 h = <b>52.56 minutes/year</b>.',
          'Now redundancy: two independent replicas, each up 99% of the time. The service is only down if both are down: 0.01 × 0.01 = 0.0001, so availability = 1 − 0.0001 = <b>99.99%</b>. Two "two-nines" machines get you four nines, as long as their failures really are independent (different power, racks, or zones).',
        ], conclusion: 'The general rule for k independent replicas, each with unavailability u: service availability = 1 − u<sup>k</sup>.' },
        { type: 'check', question: 'Two replicas, each 99% available, are running in the <b>same rack on the same power feed</b>. Why might the service end up way below the 99.99% the formula predicts?', choices: [
          { text: 'Their failures aren\'t independent: one power or rack failure takes both of them down at once.', correct: true, why: 'Right. Multiplying the unavailabilities (0.01 × 0.01) assumes the failures are independent. A shared power feed is a common cause that knocks both out together, so the real downtime is closer to that of one shared component.' },
          { text: 'Because availability gets added, not multiplied: 99% + 99%.', correct: false, why: 'Nope. You don\'t add availabilities (you\'d go over 100%). It\'s the probabilities of being <em>down</em> that multiply, when failures are independent.' },
          { text: 'Because two replicas always cut availability in half.', correct: false, why: 'No. Adding a replica can only help (it\'s another chance to be up). The problem is correlated failures, not how many replicas you have.' },
          { text: 'Because steal time on the shared host lowers availability.', correct: false, why: 'No. Steal time slows a guest down but doesn\'t make it unavailable. The problem is the shared point of failure.' },
        ] },
        { type: 'reveal', prompt: 'A guest\'s <code>top</code> shows 30% <code>st</code>, but its own run queue looks short. What\'s going on?', answer: 'The <b>host</b> is busy. For 30% of the time, the guest\'s vCPU wanted to run but the hypervisor had handed the physical core to another VM. The guest\'s scheduler can\'t see this or fix it, because it\'s happening at the second level of scheduling (vCPUs onto physical cores). The fix has to happen on the host side: fewer VMs per core, a bigger instance, or migrating the VM.' },
      ],
    },
  ],
  checkYourself: [
    { q: 'What are NIST\'s five essential characteristics of cloud computing?', a: 'On-demand self-service, broad network access, resource pooling, rapid elasticity, and measured service.' },
    { q: 'In IaaS, who manages the guest operating system?', a: 'You do, the customer. The provider only manages the hardware, the hypervisor and the data center.' },
    { q: 'What has to be true about a CPU\'s instructions for classic trap-and-emulate to work?', a: 'Every sensitive instruction (one that reads or changes machine state) also has to be privileged, so it traps when the guest runs it in user mode.' },
    { q: 'Which two Linux kernel features are containers built from, and what does each one control?', a: 'Namespaces control what a process can see (its own PIDs, network, file tree, hostname). Cgroups control what it can use (limits on CPU, memory, I/O).' },
  ],
  quiz: [
    { id: 'ch14-q1', question: 'With nested paging, the guest uses 2-level page tables and the host uses 4-level page tables. In the worst case, how many memory references does it take to translate one address after a TLB miss?', choices: [
      { text: '6', correct: false, why: 'That just adds up the levels (2 + 4). It forgets that every guest page-table entry lives at a guest-physical address that needs its own host walk.' },
      { text: '8', correct: false, why: '2 × 4 only counts the host walks for the guest entries. It leaves out the reads of the guest entries themselves and the last host walk for the data address.' },
      { text: '14', correct: true, why: 'Yes: n·m + n + m = 2·4 + 2 + 4 = 14. Each of the 2 guest entries costs 4 host reads + 1 entry read (10), plus one last 4-read host walk for the data\'s guest-physical address.' },
      { text: '24', correct: false, why: '24 is the answer for a 4-level guest on a 4-level host (Worked example 14.2), not this setup.' },
    ] },
    { id: 'ch14-q2', question: 'On an old x86 CPU, a guest kernel runs a sensitive instruction that is <em>not</em> privileged. Under pure trap-and-emulate, what happens?', choices: [
      { text: 'It runs in user mode without trapping and quietly does something different, so the hypervisor never gets a chance to emulate it.', correct: true, why: 'Exactly. That\'s the Popek and Goldberg violation on older x86: no trap means the hypervisor can\'t fake the instruction\'s effect, so the guest misbehaves. Binary translation, paravirtualization and VT-x/AMD-V were the fixes.' },
      { text: 'It traps to the hypervisor like any other privileged instruction.', correct: false, why: 'No. Only privileged instructions trap in user mode, and the whole problem is that these sensitive ones weren\'t privileged.' },
      { text: 'The CPU crashes the whole host.', correct: false, why: 'Nothing crashes. The instruction just does the "user-mode" version of its job, which is the wrong thing for a kernel. The failure is silent.' },
      { text: 'The guest automatically switches to paravirtualized mode.', correct: false, why: 'Nope. Paravirtualization means modifying the guest OS ahead of time. It isn\'t some automatic fallback.' },
    ] },
    { id: 'ch14-q3', question: 'Why does ballooning let the <em>guest</em> pick which pages to give up?', choices: [
      { text: 'Because the hypervisor isn\'t allowed to write to guest memory.', correct: false, why: 'No. The hypervisor controls all guest memory (it owns the guest-physical → host-physical mapping). The reason is about knowledge, not permission.' },
      { text: 'Because the guest knows which of its pages matter (its working set), while the hypervisor only sees anonymous frames.', correct: true, why: 'Right. Inflating the balloon creates memory pressure inside the guest, so the guest\'s own replacement policy frees its least-useful pages. Then the hypervisor reclaims those frames.' },
      { text: 'Because ballooning deduplicates identical pages across VMs.', correct: false, why: 'No, that\'s page sharing (KSM), which is a different technique.' },
      { text: 'Because the guest can then disable interrupts safely.', correct: false, why: 'That\'s unrelated. Interrupt handling is a CPU-virtualization issue, not a memory-reclamation one.' },
    ] },
    { id: 'ch14-q4', question: 'A host has 160 GB of RAM and runs 50 VMs, each promised 4 GB. What\'s the overcommit ratio?', choices: [
      { text: '0.8', correct: false, why: 'That\'s 160 / 200, which is upside down. The ratio is promised memory divided by physical memory.' },
      { text: '1.25', correct: true, why: 'Yes. Promised 50 × 4 = 200 GB, and 200 / 160 = 1.25.' },
      { text: '3.2', correct: false, why: '160 / 50 is the physical memory per VM (3.2 GB), not the overcommit ratio.' },
      { text: '40', correct: false, why: '200 − 160 = 40 GB is how much was overpromised, not a ratio.' },
    ] },
    { id: 'ch14-q5', question: 'A customer wants to run a Windows-only application on a cloud where every host runs Linux. What works?', choices: [
      { text: 'A Docker container on the Linux host', correct: false, why: 'No. Containers share the host\'s kernel, and a Linux kernel can\'t run a Windows program natively.' },
      { text: 'A cgroup with a Windows namespace', correct: false, why: 'There\'s no such thing as a "Windows namespace." Namespaces only divide up what processes see of the same (Linux) kernel.' },
      { text: 'A Windows VM on a hypervisor', correct: true, why: 'Yes. A VM virtualizes the hardware and brings its own guest kernel, so it can run a different OS than the host.' },
      { text: 'Nothing: the cloud can only run Linux.', correct: false, why: 'Nope. A hypervisor can host guests of any OS that runs on the virtual hardware.' },
    ] },
    { id: 'ch14-q6', question: 'An SLA promises 99.99% availability. How much downtime is that per (365-day) year?', choices: [
      { text: '8.76 hours', correct: false, why: 'That\'s 99.9% (three nines): 0.001 × 8,760 h.' },
      { text: '87.6 hours', correct: false, why: 'That would be 99% availability: 0.01 × 8,760 h.' },
      { text: '5.26 minutes', correct: false, why: 'That\'s roughly five nines (99.999%).' },
      { text: '52.56 minutes', correct: true, why: 'Right: 0.0001 × 8,760 h = 0.876 h = 52.56 minutes.' },
    ] },
    { id: 'ch14-q7', question: 'Two independent replicas are each 99.9% available. What\'s the availability of a service that\'s up whenever at least one replica is up?', choices: [
      { text: '99.8%', correct: false, why: 'That multiplies the availabilities, which is the formula for needing <em>both</em> up (a series system), not either one.' },
      { text: '99.9999%', correct: true, why: 'Yes. It\'s only down if both are down: 0.001 × 0.001 = 0.000001, so availability = 1 − 0.000001 = 99.9999%.' },
      { text: '99.95%', correct: false, why: 'Averaging doesn\'t apply here. Redundancy multiplies the probabilities of being down.' },
      { text: '99.9%', correct: false, why: 'That ignores the second replica, which covers almost all the time the first one is down.' },
    ] },
    { id: 'ch14-q8', question: 'A Linux guest shows a high number in the <code>st</code> column of <code>top</code>. What does that mean?', choices: [
      { text: 'The guest is swapping heavily.', correct: false, why: 'No. Swapping shows up as page-fault and I/O-wait activity, not steal time.' },
      { text: 'Another tenant is stealing data out of the guest\'s memory.', correct: false, why: 'Nope. "Steal" here is about CPU time, not a security breach.' },
      { text: 'The guest\'s scheduler has too many runnable threads.', correct: false, why: 'No. A long run queue inside the guest shows up as load, not steal. Steal is time taken by the level below the guest.' },
      { text: 'Its vCPUs wanted to run, but the hypervisor was running something else on the physical cores.', correct: true, why: 'Right. Steal time is the price of the second level of scheduling: vCPUs waiting for physical cores while the guest thinks they\'re running.' },
    ] },
    { id: 'ch14-q9', question: 'Why do clouds usually use hardware-assisted virtualization (Intel VT-x, AMD-V) these days?', choices: [
      { text: 'It gives the CPU a mode for running guests, so unmodified guest OSes run and trap cleanly.', correct: true, why: 'Yes. Hardware assistance closes the old x86 gap (sensitive but unprivileged instructions) without rewriting code on the fly or modifying the guest.' },
      { text: 'It gets rid of the need for a hypervisor.', correct: false, why: 'No. You still need a hypervisor to create VMs and handle the traps. The hardware just makes trapping clean.' },
      { text: 'It lets containers run a different kernel.', correct: false, why: 'Nope. Containers share the host kernel no matter what CPU features you have.' },
      { text: 'It eliminates TLB misses.', correct: false, why: 'No. TLB misses still happen, and with nested paging they cost more than without virtualization.' },
    ] },
    { id: 'ch14-q10', question: 'Each day, the load needs 3 servers for 12 hours and 9 servers for 12 hours. Compared with provisioning for the peak, how much does autoscaling save?', choices: [
      { text: '25%', correct: false, why: 'Double-check the arithmetic: peak = 9 × 24 = 216 server-hours, and autoscaled = 3 × 12 + 9 × 12 = 144.' },
      { text: '50%', correct: false, why: 'That would mean using half the peak capacity on average. Here the average is (3 + 9)/2 = 6 of the 9 servers.' },
      { text: 'About 33%', correct: true, why: 'Right: (216 − 144) / 216 = 72 / 216 = 1/3 ≈ 33.3%.' },
      { text: '66%', correct: false, why: '144 / 216 ≈ 66.7% is the fraction you still pay for, not the fraction you save.' },
    ] },
    { id: 'ch14-q11', question: 'Why is a paravirtual (virtio) network device faster than an emulated one?', choices: [
      { text: 'Because it gives the VM exclusive ownership of the physical card.', correct: false, why: 'No, that\'s device passthrough (SR-IOV), not virtio.' },
      { text: 'Because the guest driver knows it\'s in a VM and swaps requests through shared-memory rings instead of trapping on every device-register access.', correct: true, why: 'Yes. An emulated device traps on every access to its fake registers. Virtio batches work through shared rings, so you need way fewer traps.' },
      { text: 'Because it uses binary translation.', correct: false, why: 'No. Binary translation is a CPU-virtualization technique, not an I/O one.' },
      { text: 'Because emulated devices are always turned off in clouds.', correct: false, why: 'Nope. Emulated devices are still used for compatibility. They\'re just slower.' },
    ] },
    { id: 'ch14-q12', question: 'Which statement about a container\'s processes is true?', choices: [
      { text: 'They run inside a small guest kernel.', correct: false, why: 'No. Containers don\'t have a guest kernel; that\'s a VM.' },
      { text: 'The host can\'t see them.', correct: false, why: 'Nope. Namespaces hide the host from the container, not the other way around.' },
      { text: 'They run on the host kernel and show up in the host\'s process list (with different PIDs).', correct: true, why: 'Right. Container processes are just ordinary host processes. Inside its PID namespace, a container\'s first process sees itself as PID 1, but the host sees it under a normal PID.' },
      { text: 'Only Kubernetes can start them.', correct: false, why: 'No. Kubernetes orchestrates containers across machines, but a container is just isolated processes, and tools like Docker start them on one host.' },
    ] },
  ],
  practice: [
    { id: 'ch14-p1', level: 'Easy', prompt: 'Sort each one into IaaS, PaaS, SaaS or FaaS: (a) Amazon EC2, (b) Microsoft 365, (c) Heroku, (d) AWS Lambda, (e) Azure Virtual Machines, (f) Google Docs.', answer: '(a) IaaS. (b) SaaS. (c) PaaS. (d) FaaS / serverless. (e) IaaS. (f) SaaS.' },
    { id: 'ch14-p2', level: 'Easy', prompt: 'You run VirtualBox on your laptop to try out Ubuntu. A data center runs VMware ESXi directly on its servers. Which one is Type 1 and which is Type 2? Explain.', answer: 'VirtualBox is <b>Type 2</b>: it runs as an application on your laptop\'s host OS (Windows or macOS). ESXi is <b>Type 1</b>: it\'s installed straight onto the server hardware with no host OS underneath, which gets data centers better performance and isolation.' },
    { id: 'ch14-p3', level: 'Medium', prompt: 'A guest OS running under a trap-and-emulate hypervisor executes the instruction that disables interrupts. Walk through what happens step by step, and explain why the hypervisor can\'t just let the instruction run.', answer: `<ol>
<li>The guest kernel is really running in user mode.</li>
<li>Disabling interrupts is a privileged instruction, so running it in user mode causes a trap into the hypervisor.</li>
<li>The hypervisor figures out which VM trapped and records "interrupts disabled" in that VM's virtual CPU state. From then on it holds off on delivering virtual interrupts to that VM.</li>
<li>It moves the guest's instruction pointer past the instruction and resumes the guest.</li>
</ol>
It can't let the instruction run for real, because that would disable interrupts for the <b>whole physical machine</b>: every other VM and the hypervisor itself (which needs the timer interrupt to schedule VMs). One guest could freeze everybody.` },
    { id: 'ch14-p4', level: 'Medium', prompt: 'A host has 128 GB of RAM and runs 24 VMs, each promised 6 GB. (a) What\'s the overcommit ratio? (b) If each VM uses 4 GB on average, does it fit? (c) Name two things the hypervisor can do if demand suddenly goes over physical memory.', answer: '(a) Promised 24 × 6 = 144 GB, so the ratio = 144 / 128 = <b>1.125</b>.<br>(b) Average use is 24 × 4 = 96 GB &lt; 128 GB, so <b>yes</b>, with 32 GB of headroom left.<br>(c) Any two of these: <b>ballooning</b> (get guests to give up their least-useful pages); <b>page sharing</b> (merge identical pages, copy-on-write); <b>swapping</b> guest memory to disk (and risking thrashing); <b>live-migrating</b> some VMs to a host with less load.' },
    { id: 'ch14-p5', level: 'Medium', prompt: 'With nested paging, the guest uses 3-level page tables and the host uses 4-level page tables. In the worst case, how many memory references does it take to translate one address after a TLB miss? Show the formula.', answer: 'With n = 3 (guest) and m = 4 (host): n·m + n + m = 12 + 3 + 4 = <b>19</b> references.<br>Why: each of the 3 guest page-table entries needs a 4-reference host walk plus 1 read of the entry itself (3 × 5 = 15), and then the final guest-physical address needs one more host walk (4). So 15 + 4 = 19. You get the same thing from (n + 1)(m + 1) − 1 = 4 × 5 − 1 = 19.' },
    { id: 'ch14-p6', level: 'Medium', prompt: 'An SLA promises 99.95% availability. How many minutes of downtime is that in a 30-day month? Then: a service runs three independent replicas, each 98% available. What\'s the service\'s availability?', answer: 'A 30-day month has 30 × 24 × 60 = 43,200 minutes. Allowed downtime = 0.0005 × 43,200 = <b>21.6 minutes</b>.<br>Three replicas: the service is only down if all three are down: 0.02³ = 0.000008. Availability = 1 − 0.000008 = <b>99.9992%</b> (assuming the failures are independent).' },
    { id: 'ch14-p7', level: 'Medium', prompt: 'Each day, load needs 4 servers for 8 hours, 12 servers for 10 hours and 8 servers for 6 hours, at $0.20 per server-hour. Compare the daily cost of provisioning for the peak against autoscaling, and give the percentage you save.', answer: 'The peak is 12 servers. Provisioning for the peak: 12 × 24 = 288 server-hours × $0.20 = <b>$57.60/day</b>.<br>Autoscaling: 4 × 8 + 12 × 10 + 8 × 6 = 32 + 120 + 48 = 200 server-hours × $0.20 = <b>$40.00/day</b>.<br>Saved: (288 − 200) / 288 ≈ <b>30.6%</b>.' },
    { id: 'ch14-p8', level: 'Exam', prompt: 'For each scenario, pick a VM or a container and justify your pick: (a) running a Windows-only legacy app on Linux servers; (b) deploying 200 copies of a small web service that has to start in under a second; (c) hosting code from untrusted customers who might try to attack each other.', answer: '(a) <b>VM</b>: a container shares the host\'s Linux kernel and can\'t run a Windows program natively, while a Windows VM brings its own kernel.<br>(b) <b>Containers</b>: they start in well under a second (it\'s a process start, not an OS boot) and each copy is small, so 200 copies are cheap.<br>(c) <b>VMs</b>: hypervisor isolation is stronger than a shared kernel, where a single kernel bug could let a container escape and go after the others. (Clouds often run untrusted containers inside lightweight VMs, like AWS Firecracker microVMs, to get the benefits of both.)' },
    { id: 'ch14-p9', level: 'Exam', prompt: 'Explain how these OS concepts from earlier chapters show up again in cloud computing: (a) copy-on-write, (b) the user/kernel mode boundary, (c) demand paging, (d) CPU scheduling.', answer: '(a) <b>Copy-on-write:</b> <code>fork</code> shares pages until one side writes. Hypervisors use the same trick to share identical pages across VMs (KSM), and container images share read-only layers.<br>(b) <b>User/kernel boundary:</b> trap-and-emulate runs the guest kernel in user mode so its privileged instructions trap to the hypervisor. It\'s the same mechanism as a system call.<br>(c) <b>Demand paging:</b> memory overcommitment bets that VMs won\'t touch all the memory they were promised, just like demand paging bets that a process won\'t touch all its pages. Ballooning and swapping are the "page replacement" when the bet goes wrong.<br>(d) <b>CPU scheduling:</b> the hypervisor schedules vCPUs onto physical cores (steal time is the waiting), and Kubernetes schedules containers onto machines, which is basically CPU scheduling at the scale of a whole cluster.' },
  ],
};
