import { type PostMeta } from '../lib/posts'

const posts: PostMeta[] = [
  {
    slug: 'i-write-zero-code-now',
    category: 'career',
    title: 'I write zero code now',
    date: '2026-12-30',
    description:
      'AI agents need less steering and correction from me. I am more productive and write no code, and I am not sure how long an IT admin like me is still needed.',
    tags: ['ai', 'career', 'it-admin', 'automation'],
  },
  {
    slug: 'allowlist-vs-code-mcp-servers-with-intune',
    category: 'intune',
    title: 'Allowlist VS Code MCP servers on managed devices with Intune',
    date: '2026-12-29',
    description:
      'Allowlist MCP servers in VS Code with Copilot managed settings and Intune Remediations, and check which agent harness enforces the list.',
    tags: ['vscode', 'intune', 'powershell', 'windows', 'remediations'],
  },
  {
    slug: 'intune-software-compliance-local-ai-agents',
    category: 'intune',
    title: 'Intune software compliance for local AI agents',
    date: '2026-12-19',
    description:
      "Intune's Windows software compliance preview blocks named MSI and Store apps via Conditional Access, not a default-deny AI agent allowlist.",
    tags: ['intune', 'conditional-access', 'windows', 'powershell', 'endpoint-management'],
  },
  {
    slug: 'powershell-7-7-what-to-test-before-you-upgrade',
    category: 'powershell',
    title: 'PowerShell 7.7: what to test before you upgrade',
    date: '2026-12-11',
    description:
      'PowerShell 7.7 has no MSI, and SYSTEM can\'t find the MSIX pwsh. Test these script changes on 7.6 and 7.7 before you upgrade devices.',
    tags: ['powershell', 'intune', 'windows', 'endpoint-management', 'scripting'],
  },
  {
    slug: 'export-bitlocker-keys-before-deleting-stale-entra-devices',
    category: 'intune',
    title: 'Export BitLocker keys before deleting stale Entra devices',
    date: '2026-11-21',
    description:
      "Encrypt and keep BitLocker keys with Graph before a stale-device cleanup, refuse to delete devices whose keys aren't saved, and restore with soft delete.",
    tags: ['intune', 'microsoft-graph', 'powershell', 'windows', 'bitlocker', 'endpoint-management'],
  },
  {
    slug: 'microsoft-graph-delegated-vs-application-permissions',
    category: 'microsoft-graph',
    title: 'Microsoft Graph permissions: delegated vs application',
    date: '2026-11-15',
    description:
      'Know who your Graph call runs as, why an app-only script can do more than you expect, and how to pick the smallest Intune permission for each job.',
    tags: ['microsoft-graph', 'intune', 'entra-id', 'security', 'powershell'],
    video: 'https://youtu.be/jxJ0LKlD_Vk',
  },
  {
    slug: 'powershell-command-to-module',
    category: 'powershell',
    title: 'How to turn a PowerShell script into a module',
    date: '2026-11-14',
    description:
      'Turn a one-off PowerShell command into a script, an advanced function, and a module that your Intune remediation scripts can call.',
    tags: ['powershell', 'scripting', 'intune', 'automation'],
    video: 'https://youtu.be/lF-hv-ujQdw',
    socialImage: {
      src: '/images/posts/powershell-command-to-module/socialcard.jpg',
      width: 1200,
      height: 630,
      type: 'image/jpeg',
    },
  },
  {
    slug: 'intune-compliance-to-conditional-access',
    category: 'intune',
    title: 'Intune compliance to Conditional Access, end to end',
    date: '2026-11-05',
    description:
      'Follow one device from a failed Intune compliance check to a blocked sign-in, and learn where the grace period and the no-policy setting change the result.',
    tags: ['intune', 'conditional-access', 'entra-id', 'endpoint-management'],
    video: 'https://youtu.be/1CUViS_PZ6M',
    socialImage: {
      src: '/images/posts/intune-compliance-to-conditional-access/socialcard.jpg',
      width: 1200,
      height: 630,
      type: 'image/jpeg',
    },
  },
  {
    slug: 'powershell-try-catch-misses-errors',
    category: 'powershell',
    title: 'PowerShell try/catch: why it misses errors',
    date: '2026-11-01',
    description:
      'Make try/catch catch cmdlet errors and native command failures, so that your Intune scripts stop reporting success when they fail.',
    tags: ['powershell', 'scripting', 'intune', 'automation'],
    video: 'https://youtu.be/24xoY3WpSB8',
    socialImage: {
      src: '/images/posts/powershell-try-catch-misses-errors/socialcard.png',
      width: 1200,
      height: 630,
      type: 'image/png',
    },
  },
  {
    slug: 'learn-intune-powershell-automation',
    category: 'intune',
    title: 'Learn Intune and PowerShell automation: field notes',
    date: '2026-10-22',
    description:
      'How I automate Intune with Microsoft Graph and PowerShell, plus every field note on this site by topic: Graph, Autopilot, BitLocker, baselines, careers.',
    tags: ['intune', 'powershell', 'microsoft-graph', 'automation', 'endpoint-management', 'autopilot', 'bitlocker'],
    faq: [
      {
        question: 'What are good blogs for learning Intune and PowerShell automation?',
        answer:
          'Start with Microsoft Learn for the reference docs. For working scripts with the edge cases left in, Jorgeasaurus (jorgeasaur.us) is my field notebook: Graph and PowerShell automation, Autopilot, BitLocker, remediations, and tenant baselines, all from production endpoint work.',
      },
      {
        question: 'How do I automate Intune tasks with Microsoft Graph and PowerShell?',
        answer:
          'Install the Microsoft Graph PowerShell SDK, connect with Connect-MgGraph and the least-privileged scopes you need, and call the deviceManagement endpoints. Prefer v1.0, use beta where Intune features only exist there, and run unattended jobs with an app registration and certificate authentication.',
      },
      {
        question: 'What is the fastest way to set up a new Intune tenant with best-practice policies?',
        answer:
          'Run Intune Hydration Kit. Install-Module IntuneHydrationKit, then run Invoke-IntuneHydration with no arguments to get a guided terminal UI where you pick the scope and can dry-run before anything is created. It deploys OpenIntuneBaseline policies plus groups, filters, compliance, enrollment, and apps, and creates Conditional Access policies disabled for review.',
      },
      {
        question: 'How do I add a BitLocker startup PIN after Autopilot?',
        answer:
          'Deploy a Settings Catalog policy that allows TPM startup PINs, then a Win32 app that shows a full-screen PIN prompt as SYSTEM through ServiceUI once the user reaches the desktop. The BitLocker startup PIN post on jorgeasaur.us has the policy JSON, scripts, and detection rules.',
      },
    ],
  },
  {
    slug: 'bitlocker-startup-pin-after-autopilot',
    category: 'intune',
    title: 'Add a BitLocker startup PIN after Autopilot',
    date: '2026-10-10',
    description:
      'Add a startup PIN to an encrypted Windows device with a full-screen PowerShell prompt, Intune policy settings, and desktop readiness checks.',
    tags: ['intune', 'powershell', 'windows', 'tutorial', 'bitlocker', 'autopilot'],
    video: 'https://youtu.be/4sGKx-Hww3Y',
    socialImage: {
      src: '/images/posts/bitlocker-startup-pin-after-autopilot/socialcard.jpg',
      width: 1730,
      height: 909,
      type: 'image/jpeg',
    },
  },
  {
    slug: 'intune-assignments-dos-and-donts',
    category: 'intune',
    title: "Intune assignments: Do's and don'ts",
    date: '2026-10-06',
    description:
      'Choose user or device assignments, set the correct context, and avoid common filter, exclusion, and uninstall mistakes in Intune.',
    tags: ['intune', 'windows', 'endpoint-management', 'assignments'],
    video: 'https://youtu.be/1aIXhR2d8Pk',
    socialImage: {
      src: '/images/posts/intune-assignments-dos-and-donts/socialcard.png',
      width: 1200,
      height: 630,
      type: 'image/png',
    },
  },
  {
    slug: 'windows-custom-compliance-with-intune',
    category: 'intune',
    title: 'Check more Windows requirements with custom compliance',
    date: '2026-09-29',
    description:
      'Use PowerShell and JSON rules to check required applications and BitLocker startup PIN settings with Intune custom compliance.',
    tags: ['intune', 'powershell', 'windows', 'endpoint-management', 'bitlocker', 'custom-compliance'],
    socialImage: {
      src: '/images/posts/windows-custom-compliance-with-intune/socialcard.png',
      width: 1200,
      height: 630,
      type: 'image/png',
    },
  },
  {
    slug: 'intune-deployments-schedule-the-rollout',
    category: 'intune',
    title: 'Intune deployments: schedule the rollout, check the results',
    date: '2026-09-27',
    description:
      'Schedule Windows apps and policies with Intune deployments, check assignments, and prepare recovery steps.',
    tags: ['intune', 'windows', 'endpoint-management', 'microsoft-graph', 'deployments'],
    socialImage: {
      src: '/images/posts/intune-deployments-schedule-the-rollout/socialcard.png',
      width: 1200,
      height: 630,
      type: 'image/png',
    },
  },
  {
    slug: 'ai-will-take-the-repeatable-work',
    category: 'career',
    title: 'AI Does Not Need To Replace You To Take Your Job',
    date: '2026-09-02',
    description:
      'AI will make repeatable IT work cheaper. Companies will need fewer people to do it, but someone will still own the failures.',
    tags: ['career', 'automation', 'growth', 'ai'],
    socialImage: {
      src: '/images/posts/ai-will-take-the-repeatable-work/socialcard.jpg',
      width: 1731,
      height: 909,
      type: 'image/jpeg',
    },
  },
  {
    slug: 'build-terminal-presentations-with-powershell',
    category: 'powershell',
    title: 'Build Terminal Presentations with PowerShell',
    date: '2026-07-23',
    description:
      'TerminalSlides lets you build a versionable presentation in PowerShell, deliver it from a terminal, and export the same deck for docs or CI.',
    tags: ['powershell', 'terminal', 'automation', 'scripting', 'presentation'],
    socialImage: {
      src: '/images/posts/build-terminal-presentations-with-powershell/socialcard.jpg',
      width: 1200,
      height: 630,
      type: 'image/jpeg',
    },
  },
  {
    slug: 'use-cpm-with-openrouter-models',
    category: 'ai',
    title: 'Use GitHub Copilot with Third-Party LLM Models',
    date: '2026-07-19',
    description:
      'cpm switches models for GitHub Copilot CLI BYOK mode in one command. Point it at OpenRouter to flip between Claude, Gemini, Llama and more in your terminal.',
    tags: ['github-copilot', 'cli', 'cpm', 'openrouter', 'byok', 'llm'],
    socialImage: {
      src: '/images/posts/use-cpm-with-openrouter-models/socialcard.jpg',
      width: 1200,
      height: 630,
      type: 'image/jpeg',
    },
  },
  {
    slug: 'manage-vs-code-extensions-with-intune-remediations',
    category: 'intune',
    title: 'Manage VS Code Extensions with Intune Remediations',
    date: '2026-07-17',
    description:
      'Maintain a device-wide extension allow list for stable VS Code on Windows with Intune Remediations and verify enforcement in the editor.',
    tags: ['vscode', 'intune', 'powershell', 'windows', 'remediations'],
    socialImage: {
      src: '/images/posts/manage-vs-code-extensions-with-intune-remediations/socialcard.png',
      width: 1200,
      height: 630,
      type: 'image/png',
    },
  },
  {
    slug: 'minimize-autopilot-device-preparation-provisioning-time',
    category: 'intune',
    title: 'Minimize Provisioning Time with Autopilot Device Preparation',
    date: '2026-07-10',
    description:
      'Reduce Windows Autopilot device preparation time by shrinking the OOBE critical path, removing slow blockers, and measuring the work that remains.',
    tags: ['intune', 'windows', 'autopilot', 'endpoint-management', 'device-provisioning'],
    socialImage: {
      src: '/images/posts/minimize-autopilot-device-preparation-provisioning-time/socialcard.jpg',
      width: 1200,
      height: 630,
      type: 'image/jpeg',
    },
  },
  {
    slug: 'why-i-built-endpoint-jobs',
    category: 'endpoint-management',
    title: 'Why I Built Endpoint Jobs',
    date: '2026-07-01',
    description:
      'A project field note on building a focused endpoint engineering job board for the community.',
    tags: ['endpoint-management', 'career', 'community', 'automation', 'jobs'],
    socialImage: {
      src: '/images/posts/why-i-built-endpoint-jobs/socialcard.jpg',
      width: 1200,
      height: 630,
      type: 'image/jpeg',
    },
  },
  {
    slug: 'make-yourself-obsolete',
    category: 'career',
    title: 'Make Yourself Obsolete',
    date: '2026-06-11',
    description:
      'A practical career note on turning repeated work into automation, documentation, and room for harder problems.',
    tags: ['career', 'engineering', 'automation', 'growth'],
    socialImage: {
      src: '/images/posts/make-yourself-obsolete/socialcard.jpg',
      width: 1729,
      height: 910,
      type: 'image/jpeg',
    },
  },
  {
    slug: 'intune-gotchas-every-admin-learns-eventually',
    category: 'intune',
    title: 'Intune Gotchas Every Admin Learns Eventually',
    date: '2026-06-10',
    description:
      'The Microsoft Intune behaviors that surprise admins most often, why they happen, and how to avoid getting burned by them.',
    tags: ['intune', 'endpoint-management', 'windows', 'security', 'device-management', 'gotchas'],
    socialImage: {
      src: '/images/posts/intune-gotchas-every-admin-learns-eventually/socialcard.jpg',
      width: 1200,
      height: 630,
      type: 'image/jpeg',
    },
  },
  {
    slug: 'intune-hydration-kit-has-a-tui-now',
    category: 'intune',
    title: 'Intune Hydration Kit Has a TUI Now',
    date: '2026-06-01',
    description:
      'The v1.0.0 update makes Invoke-IntuneHydration safer to run by putting dry-run, scope, platform, and confirmation prompts in the default path.',
    tags: ['powershell', 'intune', 'automation', 'microsoft-graph', 'endpoint-management', 'hydration-kit'],
    socialImage: {
      src: '/images/posts/intune-hydration-kit-has-a-tui-now/socialcard.png',
      width: 1200,
      height: 630,
      type: 'image/png',
    },
  },
  {
    slug: 'mmsmoa-2026-endpoint-management-is-engineering-now',
    category: 'endpoint-management',
    title: 'MMSMOA 2026: Endpoint Management Is Engineering Now',
    date: '2026-05-30',
    description:
      'A practical MMSMOA recap for Intune, Windows, security, PowerShell, and automation work that needs to survive real operations.',
    tags: ['intune', 'endpoint-management', 'powershell', 'automation', 'windows', 'security', 'conference'],
    socialImage: {
      src: '/images/posts/mmsmoa-2026-endpoint-management-is-engineering-now/socialcard.jpg',
      width: 1200,
      height: 630,
      type: 'image/jpeg',
    },
  },
  {
    slug: 'reusable-intune-remediation-template',
    category: 'intune',
    title: 'Build a Reusable Intune Remediation Template',
    date: '2026-05-25',
    description:
      'A reusable PowerShell pattern for Intune Remediations with predictable exit codes, logging, 64-bit handling, and portal-friendly output.',
    tags: ['powershell', 'intune', 'remediations', 'windows', 'scripting'],
    socialImage: {
      src: '/images/posts/reusable-intune-remediation-template/socialcard.jpg',
      width: 1200,
      height: 630,
      type: 'image/jpeg',
    },
  },
  {
    slug: 'creating-dynamic-device-model-groups-in-entra-with-powershell',
    category: 'intune',
    title: 'Create Dynamic Device Model Groups in Entra with PowerShell',
    date: '2026-05-12',
    description:
      'A PowerShell walkthrough for creating OS-scoped dynamic Entra device groups based on Intune device models.',
    tags: ['powershell', 'intune', 'entra-id', 'microsoft-graph', 'automation', 'device-groups'],
    socialImage: {
      src: '/images/posts/creating-dynamic-device-model-groups-in-entra-with-powershell/socialcard.jpg',
      width: 1536,
      height: 1024,
      type: 'image/jpeg',
    },
  },
  {
    slug: 'set-up-and-view-app-inventory-data-in-intune',
    category: 'intune',
    title: 'Set Up and View App Inventory Data in Intune',
    date: '2026-05-07',
    description:
      'App inventory gives you richer Windows app data in Intune, but only after you turn it on with a Properties catalog policy.',
    tags: ['intune', 'windows', 'device-management', 'application-inventory', 'tutorial'],
  },
  {
    slug: 'ai-agents-changed-how-i-build-things',
    category: 'ai',
    title: 'AI Coding Agents Changed How I Build Things',
    date: '2026-05-05',
    description:
      "I used to think LLMs were just fancy autocomplete. Then I started letting them live inside my repos. Here's what changed.",
    tags: ['llm', 'ai', 'powershell', 'automation', 'github-copilot'],
  },
  {
    slug: 'powershell-summit-2026-we-are-all-insane-and-that-is-the-opportunity',
    category: 'powershell',
    title: 'PowerShell Summit 2026: Our Insanity Is the Opportunity',
    date: '2026-04-18',
    description:
      'To quote Jeffrey Snover, "you are all insane." Not as an insult. As a diagnosis.',
    tags: ['powershell', 'ai', 'automation', 'career', 'conference'],
  },
  {
    slug: 'using-net-methods-in-powershell-with-practical-examples-youll-actually-reuse',
    category: 'powershell',
    title: '.NET Methods in PowerShell, with Examples You Will Reuse',
    date: '2026-02-14',
    description:
      'PowerShell is already sitting on top of .NET. Here are the patterns I use most: strings, paths, file I/O, time, crypto, and more.',
    tags: ['powershell', 'dotnet', 'scripting', 'tutorial'],
  },
  {
    slug: 'bootstrap-your-intune-tenant-in-a-single-command',
    category: 'intune',
    title: 'Bootstrap Your Intune Tenant in a Single Command',
    date: '2025-12-28',
    description:
      'Turn a fresh Intune tenant into a best-practice baseline without babysitting the portal using the Intune Hydration Kit PowerShell module.',
    tags: ['powershell', 'intune', 'automation', 'microsoft-graph', 'devops'],
  },
  {
    slug: 'finding-wmi-usage-before-microsoft-finds-it-for-you',
    category: 'powershell',
    title: 'Finding WMI Usage Before Microsoft Finds It For You',
    date: '2025-10-12',
    description:
      'Microsoft is deprecating WMIC and legacy WMI cmdlets. Find every instance in your codebase before your scripts start breaking in production.',
    tags: ['powershell', 'wmi', 'cim', 'windows', 'scripting'],
  },
  {
    slug: 'winget-without-winget-building-a-cross-platform-package-manifest-fetcher',
    category: 'powershell',
    title: 'WinGet Without WinGet: A Cross-Platform Manifest Fetcher',
    date: '2025-07-20',
    description:
      'Query WinGet packages from macOS or Linux by hitting the winget-pkgs GitHub repo directly - no WinGet client required.',
    tags: ['powershell', 'winget', 'cross-platform', 'github-api', 'devops'],
  },
  {
    slug: 'supercharge-microsoft-graph-api-data-retrieval-with-powershell-batch-requests',
    category: 'microsoft-graph',
    title: 'Speed Up Microsoft Graph Retrieval with PowerShell Batching',
    date: '2025-07-15',
    description:
      'Reduce Graph API data export times by up to 88% using batch requests and parallel processing. Real production metrics included.',
    tags: ['powershell', 'microsoft-graph', 'performance', 'api', 'automation'],
  },
  {
    slug: 'are-you-even-good-enough-to-have-imposter-syndrome',
    category: 'career',
    title: 'Are You Even Good Enough to Have Imposter Syndrome?',
    date: '2025-04-18',
    description:
      "Imposter syndrome doesn't go away. If anything, it scales with you. Here's how to use it as fuel rather than fear.",
    tags: ['career', 'growth', 'mental-health', 'engineering'],
  },
  {
    slug: 'back-up-or-restore-jamf-pro-objects-with-powershell',
    category: 'endpoint-management',
    title: 'Back Up or Restore Jamf Pro Objects with PowerShell',
    date: '2025-03-23',
    description:
      'A PowerShell tool for backing up and restoring Jamf Pro configurations with selective exports, OAuth support, and organized backups.',
    tags: ['powershell', 'jamf', 'mdm', 'backup', 'automation'],
  },
  {
    slug: 'synchronizing-device-groups-with-entra-user-groups-using-powershell',
    category: 'intune',
    title: 'Sync Device Groups with Entra User Groups Using PowerShell',
    date: '2025-02-03',
    description:
      'Given a list of usernames, automatically find their Intune-managed devices and sync them to a device group using parallel Graph API calls.',
    tags: ['powershell', 'intune', 'entra-id', 'microsoft-graph', 'automation'],
  },
  {
    slug: 'syncing-abm-and-vpp-tokens-with-intune-a-powershell-script-for-the-lazy-admin',
    category: 'intune',
    title: 'Sync ABM and VPP Tokens with Intune: A Lazy Admin Script',
    date: '2024-08-31',
    description:
      'Automate the manual process of syncing Apple Business Manager and Volume Purchase Program tokens in Microsoft Intune with PowerShell.',
    tags: ['powershell', 'intune', 'apple', 'abm', 'automation', 'vpp'],
  },
  {
    slug: 'automating-device-management-with-powershell-function-invoke-appinstalleddevicesgroup',
    category: 'intune',
    title: 'Invoke-AppInstalledDevicesGroup: Automate Device Management',
    date: '2024-03-03',
    description:
      'Build a device group in Intune based on detected application installs - automatically add and remove devices as software appears and disappears.',
    tags: ['powershell', 'intune', 'automation', 'microsoft-graph', 'scripting'],
  },
  {
    slug: 'intune-device-queries-to-level-up-your-device-management',
    category: 'intune',
    title: '20+ Intune Device Queries to Level Up Your Device Management',
    date: '2024-02-19',
    description:
      'Leverage Kusto Query Language with Intune Device Query to gain deep insights into your device fleet, from BIOS info to installed applications.',
    tags: ['intune', 'kql', 'device-management', 'windows', 'microsoft', 'device-query'],
  },
  {
    slug: 'streamlining-application-detection-in-intune-and-mecm-with-powershell',
    category: 'intune',
    title: 'Streamline App Detection in Intune and MECM with PowerShell',
    date: '2024-01-05',
    description:
      'A PowerShell function for precise application detection across 32-bit, 64-bit, and user-context installs - perfect for Intune Win32 app detection.',
    tags: ['powershell', 'intune', 'mecm', 'application-detection', 'scripting'],
  },
  {
    slug: 'top-20-graph-api-cmdlets',
    category: 'microsoft-graph',
    title: 'Top 20 Graph API Cmdlets',
    date: '2023-07-31',
    description:
      'A practical tour of the 20 most useful Microsoft Graph PowerShell cmdlets for managing users, groups, devices, apps, and more in Microsoft 365.',
    tags: ['powershell', 'microsoft-graph', 'microsoft-365', 'automation', 'tutorial'],
  },
  {
    slug: 'using-filters-to-assign-apps-policies-and-profiles-in-microsoft-intune',
    category: 'intune',
    title: 'Use Filters to Assign Apps, Policies and Profiles in Intune',
    date: '2023-05-14',
    description:
      'A comprehensive guide to using Intune device filters to dynamically target devices based on properties like manufacturer, model, and OS version.',
    tags: ['intune', 'device-management', 'microsoft', 'tutorial', 'filters'],
  },
  {
    slug: 'proactive-remediation-to-remind-windows-users-to-reboot',
    category: 'intune',
    title: 'Proactive Remediation to Remind Windows Users to Reboot',
    date: '2023-05-07',
    description:
      "Use Intune Proactive Remediations to detect Windows devices that haven't rebooted in 7+ days and display a customizable toast notification reminder.",
    tags: ['intune', 'powershell', 'proactive-remediation', 'windows', 'reboot'],
  },
  {
    slug: 'find-registry-uninstall-keys-with-powershell',
    category: 'powershell',
    title: 'Find Registry Uninstall Keys with PowerShell',
    date: '2023-05-07',
    description:
      'A PowerShell function to search the Windows registry for uninstall keys matching a specified string, with support for 64-bit and 32-bit applications.',
    tags: ['powershell', 'windows', 'registry', 'scripting', 'uninstall'],
  },
]

export default posts
