import { type PostImage, type PostImageSet } from '../lib/posts'

const postImages: Record<string, PostImageSet> = {
  'set-up-and-view-app-inventory-data-in-intune': [
    {
      src: '/images/posts/set-up-and-view-app-inventory-data-in-intune/create-profile-properties-catalog.png',
      alt: 'The Intune create profile pane with Windows 10 and later selected as the platform and Properties catalog selected as the profile type.',
      caption: 'Create a Windows Properties catalog profile before App inventory can report anything useful.',
    },
    {
      src: '/images/posts/set-up-and-view-app-inventory-data-in-intune/applicationproperties-selected.png',
      alt: 'The Intune Properties picker with ApplicationProperties selected and application inventory fields shown.',
      caption: 'ApplicationProperties is where the App inventory columns are selected.',
    },
    {
      src: '/images/posts/set-up-and-view-app-inventory-data-in-intune/app-inventory-tab-sanitized.png',
      alt: 'The App inventory tab on a Windows device in Intune with sensitive device details cropped out.',
      caption: 'After check-in, App inventory appears under the device All apps view.',
    },
  ],
  'creating-dynamic-device-model-groups-in-entra-with-powershell': [
    {
      src: '/images/posts/creating-dynamic-device-model-groups-in-entra-with-powershell/Screenshot1_Whatif.png',
      alt: 'PowerShell running New-DynamicDeviceModelGroups with WhatIf to preview dynamic Entra device group creation.',
    },
    {
      src: '/images/posts/creating-dynamic-device-model-groups-in-entra-with-powershell/GroupPage.jpeg',
      alt: 'An Entra dynamic device group created for a Windows device model.',
    },
    {
      src: '/images/posts/creating-dynamic-device-model-groups-in-entra-with-powershell/Dynamic%20Rules.png',
      alt: 'The dynamic membership rule for an OS-scoped device model group in Entra.',
    },
    {
      src: '/images/posts/creating-dynamic-device-model-groups-in-entra-with-powershell/WhatIfTable.png',
      alt: 'The function output returned as table-formatted objects after a WhatIf run.',
    },
  ],
  'ai-agents-changed-how-i-build-things': [
    {
      src: '/images/posts/ai-agents-changed-how-i-build-things/ai-in-the-loop.png',
      alt: 'Diagram comparing repeated ask, copy, paste, and run steps with an AI-assisted idea, code, test, debug, fix, and ship loop.',
      caption: 'AI in the loop: context, implementation, review, and iteration staying close to the work.',
    },
  ],
  'using-net-methods-in-powershell-with-practical-examples-youll-actually-reuse': [
    {
      src: '/images/posts/using-net-methods-in-powershell-with-practical-examples-youll-actually-reuse/dotnetPS.png',
      alt: 'PowerShell and .NET connected to Windows, macOS, and Linux.',
    },
  ],
  'bootstrap-your-intune-tenant-in-a-single-command': [
    {
      src: '/images/posts/bootstrap-your-intune-tenant-in-a-single-command/IHKLogo.png',
      alt: 'Intune Hydration Kit logo with a water drop, shield, and PowerShell prompt.',
    },
  ],
  'winget-without-winget-building-a-cross-platform-package-manifest-fetcher': [
    {
      src: '/images/posts/winget-without-winget-building-a-cross-platform-package-manifest-fetcher/logo.png',
      alt: 'WinGet Manifest Fetcher logo with arrows from a PowerShell package to GitHub.',
    },
  ],
  'supercharge-microsoft-graph-api-data-retrieval-with-powershell-batch-requests': [
    {
      src: '/images/posts/supercharge-microsoft-graph-api-data-retrieval-with-powershell-batch-requests/mgBatchRequests.png',
      alt: '',
    },
  ],
  'back-up-or-restore-jamf-pro-objects-with-powershell': [
    {
      src: '/images/posts/back-up-or-restore-jamf-pro-objects-with-powershell/image-1.png',
      alt: 'JAMF_Backup folder with XML exports grouped by object type, including buildings, departments, and mobile device applications.',
    },
  ],
  'synchronizing-device-groups-with-entra-user-groups-using-powershell': [
    {
      src: '/images/posts/synchronizing-device-groups-with-entra-user-groups-using-powershell/image-2-1.png',
      alt: 'Output',
      caption: 'Output',
    },
    {
      src: '/images/posts/synchronizing-device-groups-with-entra-user-groups-using-powershell/image.png',
      alt: '',
    },
    {
      src: '/images/posts/synchronizing-device-groups-with-entra-user-groups-using-powershell/image-1.png',
      alt: '',
    },
  ],
  'syncing-abm-and-vpp-tokens-with-intune-a-powershell-script-for-the-lazy-admin': [
    {
      src: '/images/posts/syncing-abm-and-vpp-tokens-with-intune-a-powershell-script-for-the-lazy-admin/iphone.jpg',
      alt: 'An iPhone lying on a wooden table, showing its home screen',
    },
  ],
  'automating-device-management-with-powershell-function-invoke-appinstalleddevicesgroup': [
    {
      src: '/images/posts/automating-device-management-with-powershell-function-invoke-appinstalleddevicesgroup/image-7.png',
      alt: '',
    },
    {
      src: '/images/posts/automating-device-management-with-powershell-function-invoke-appinstalleddevicesgroup/image.png',
      alt: '',
    },
    {
      src: '/images/posts/automating-device-management-with-powershell-function-invoke-appinstalleddevicesgroup/image-1.png',
      alt: "I don't have many devices in my tenant at this time, so our group will be small.",
      caption: "I don't have many devices in my tenant at this time, so our group will be small.",
    },
    {
      src: '/images/posts/automating-device-management-with-powershell-function-invoke-appinstalleddevicesgroup/image-2.png',
      alt: '',
    },
    {
      src: '/images/posts/automating-device-management-with-powershell-function-invoke-appinstalleddevicesgroup/image-3.png',
      alt: '',
    },
    {
      src: '/images/posts/automating-device-management-with-powershell-function-invoke-appinstalleddevicesgroup/image-4.png',
      alt: '',
    },
    {
      src: '/images/posts/automating-device-management-with-powershell-function-invoke-appinstalleddevicesgroup/image-5.png',
      alt: '',
    },
    {
      src: '/images/posts/automating-device-management-with-powershell-function-invoke-appinstalleddevicesgroup/image-6.png',
      alt: '',
    },
  ],
  'intune-device-queries-to-level-up-your-device-management': [
    {
      src: '/images/posts/intune-device-queries-to-level-up-your-device-management/IntuneCloud.png',
      alt: '',
    },
    {
      src: '/images/posts/intune-device-queries-to-level-up-your-device-management/image.png',
      alt: '',
    },
  ],
  'streamlining-application-detection-in-intune-and-mecm-with-powershell': [
    {
      src: '/images/posts/streamlining-application-detection-in-intune-and-mecm-with-powershell/image.png',
      alt: 'This image illustrates the information returned when an application is found within the default x64 registry (HKLM registry hive). (e.g. Visual Studio Code) HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
      caption: 'This image illustrates the information returned when an application is found within the default x64 registry (HKLM registry hive). (e.g. Visual Studio Code) HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
    },
    {
      src: '/images/posts/streamlining-application-detection-in-intune-and-mecm-with-powershell/image-1.png',
      alt: 'This image illustrates the information returned when an application is found within the user context install registry (HKCU registry hive). (e.g. Spotify) HKCU:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
      caption: 'This image illustrates the information returned when an application is found within the user context install registry (HKCU registry hive). (e.g. Spotify) HKCU:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
    },
  ],
  'using-filters-to-assign-apps-policies-and-profiles-in-microsoft-intune': [
    {
      src: '/images/posts/using-filters-to-assign-apps-policies-and-profiles-in-microsoft-intune/image-14.png',
      alt: 'How filters work',
      caption: 'How filters work',
    },
    {
      src: '/images/posts/using-filters-to-assign-apps-policies-and-profiles-in-microsoft-intune/image-18.png',
      alt: '',
    },
    {
      src: '/images/posts/using-filters-to-assign-apps-policies-and-profiles-in-microsoft-intune/image-19.png',
      alt: '',
    },
    {
      src: '/images/posts/using-filters-to-assign-apps-policies-and-profiles-in-microsoft-intune/image-20.png',
      alt: '',
    },
    {
      src: '/images/posts/using-filters-to-assign-apps-policies-and-profiles-in-microsoft-intune/image-21.png',
      alt: '',
    },
  ],
  'proactive-remediation-to-remind-windows-users-to-reboot': [
    {
      src: '/images/posts/proactive-remediation-to-remind-windows-users-to-reboot/msedge_Y1moZRTqm9.gif',
      alt: '',
    },
    {
      src: '/images/posts/proactive-remediation-to-remind-windows-users-to-reboot/image-8.png',
      alt: '',
    },
    {
      src: '/images/posts/proactive-remediation-to-remind-windows-users-to-reboot/image-9.png',
      alt: '',
    },
    {
      src: '/images/posts/proactive-remediation-to-remind-windows-users-to-reboot/image-10.png',
      alt: '',
    },
    {
      src: '/images/posts/proactive-remediation-to-remind-windows-users-to-reboot/image-11.png',
      alt: '',
    },
    {
      src: '/images/posts/proactive-remediation-to-remind-windows-users-to-reboot/image-12.png',
      alt: '',
    },
    {
      src: '/images/posts/proactive-remediation-to-remind-windows-users-to-reboot/image-13.png',
      alt: '',
    },
  ],
  'find-registry-uninstall-keys-with-powershell': [
    {
      src: '/images/posts/find-registry-uninstall-keys-with-powershell/WindowsTerminal_JoBOvx6sfs.gif',
      alt: '',
    },
    {
      src: '/images/posts/find-registry-uninstall-keys-with-powershell/WindowsTerminal_OcY8frKLWJ.gif',
      alt: '',
    },
    {
      src: '/images/posts/find-registry-uninstall-keys-with-powershell/image-5.png',
      alt: '',
    },
    {
      src: '/images/posts/find-registry-uninstall-keys-with-powershell/image-6.png',
      alt: '',
    },
  ],
  'use-cpm-with-openrouter-models': [
    {
      src: '/images/posts/use-cpm-with-openrouter-models/cpm-repo.png',
      alt: 'The cpm repository on GitHub showing the one-command installer for bash, zsh, and PowerShell.',
      caption: 'cpm ships a one-command installer and lives as a sourced shell function.',
    },
    {
      src: '/images/posts/use-cpm-with-openrouter-models/openrouter-models.png',
      alt: "OpenRouter model catalog listing hundreds of models with context windows and provider badges.",
      caption: 'OpenRouter exposes a huge model catalog through one OpenAI-compatible endpoint.',
    },
    {
      src: '/images/posts/use-cpm-with-openrouter-models/openrouter-keys.png',
      alt: 'The OpenRouter API Keys page where you create and copy a new key.',
      caption: 'Create and copy an OpenRouter API key here.',
    },
    {
      src: '/images/posts/use-cpm-with-openrouter-models/copilotterminal.png',
      alt: 'The GitHub Copilot CLI running against a BYOK model selected through cpm.',
      caption: 'After cpm selects a model, copilot runs against that BYOK model in the same shell.',
    },
  ],
  'manage-vs-code-extensions-with-intune-remediations': [
    {
      src: '/images/posts/manage-vs-code-extensions-with-intune-remediations/extensions-allowed-managed-setting.png',
      alt: 'VS Code settings showing Extensions Allowed as managed by the organization with the approved extension list.',
      caption: 'VS Code marks the setting as managed and shows the allow list it parsed from the registry policy.',
    },
    {
      src: '/images/posts/manage-vs-code-extensions-with-intune-remediations/intune-remediation-basics.png',
      alt: 'Intune custom script package Basics page with a VS Code allowed extensions pilot name and description.',
      caption: 'Give the package a name and description that make its scope obvious in reports.',
    },
    {
      src: '/images/posts/manage-vs-code-extensions-with-intune-remediations/intune-remediation-review.png',
      alt: 'Intune custom script Review and create page showing the VS Code package settings and a daily pilot-group assignment.',
      caption: 'Review the execution settings and confirm the assignment is still limited to the pilot group before creating the package.',
    },
    {
      src: '/images/posts/manage-vs-code-extensions-with-intune-remediations/intune-remediation-settings.png',
      alt: 'Intune Remediations settings with the VS Code detection and remediation scripts uploaded, logged-on credentials disabled, signature enforcement disabled, and 64-bit PowerShell enabled.',
      caption: 'Upload the detection and remediation scripts, then configure the execution settings.',
    },
    {
      src: '/images/posts/manage-vs-code-extensions-with-intune-remediations/policy-diagnostics.png',
      alt: 'VS Code Policy Diagnostics report showing extensions.allowed under Applied Policy with the AllowedExtensions policy value.',
      caption: 'Policy Diagnostics confirms that VS Code read and applied the AllowedExtensions registry policy.',
    },
    {
      src: '/images/posts/manage-vs-code-extensions-with-intune-remediations/remediation-device-status.png',
      alt: 'Intune Remediations device status showing detection with issues and remediation status Issue fixed.',
      caption: 'Detection found the missing policy, remediation wrote it, and Intune recorded Issue fixed.',
    },
    {
      src: '/images/posts/manage-vs-code-extensions-with-intune-remediations/terminal-output.png',
      alt: 'Terminal output showing the detection and remediation scripts running on a managed Windows device.',
      caption: 'Detection and remediation output from a managed Windows device.',
    },
    {
      src: '/images/posts/manage-vs-code-extensions-with-intune-remediations/unallowed-extension-banner.png',
      alt: 'VS Code extension details showing that an extension cannot be installed because it is not in the allowed list.',
      caption: 'VS Code blocks an extension that is not in the managed allow list.',
    },
    {
      src: '/images/posts/manage-vs-code-extensions-with-intune-remediations/unallowed-extensions-list.png',
      alt: 'VS Code Extensions view showing approved extensions available to install and unapproved extensions blocked with warning icons.',
      caption: 'Approved extensions remain available. Unlisted extensions show a warning and cannot be installed.',
    },
    {
      src: '/images/posts/manage-vs-code-extensions-with-intune-remediations/socialcard.png',
      alt: 'Social card for the VS Code extensions with Intune Remediations post.',
      caption: 'Social card for the VS Code extensions post.',
    },
  ],
}

/* A post's hero: its image when it has exactly one. The article shows it
   under the header, and the listing's lead beside the title. */
export function postHeroImage(slug: string): PostImage | undefined {
  const images = postImages[slug] ?? []
  return images.length === 1 ? images[0] : undefined
}

export default postImages
