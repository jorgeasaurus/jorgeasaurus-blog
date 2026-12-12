using namespace System.Management.Automation
using namespace System.Management.Automation.Language
#Requires -Version 7.0
[CmdletBinding()]
param(
    [Parameter(Mandatory)]
    [ValidateNotNullOrEmpty()]
    [string]$Path
)

$formats = 'Format-Table', 'Format-List', 'Format-Custom'
# Commands whose explicit -Switch:$false changed ('*' = all switches).
$fixed = @{
    'Get-Random'      = 'Shuffle'
    'Get-SecureRandom' = 'Shuffle'
    'Split-Path'      = 'Qualifier', 'NoQualifier', 'Leaf',
        'IsAbsolute'
    'Get-TimeZone'    = 'ListAvailable'
    'Get-Uptime'      = 'Since'
    'New-Guid'        = 'Empty'
    'New-PSSession'   = 'UseWindowsPowerShell'
    'Test-Connection' = 'Repeat', 'MtuSize', 'Traceroute'
    'Where-Object'    = '*'
    'ConvertFrom-Csv' = '*'
    'ConvertTo-Csv'   = '*'
    'Export-Csv'      = '*'
    'Import-Csv'      = '*'
}

function Get-Note {
    param($Name, $Defs, $Params, $Positional, $Text)
    $on = {
        param($Key)
        $Params.ContainsKey($Key) -and
            $Params[$Key]?.Extent.Text -ne '$false'
    }
    if ($Name -eq 'New-Guid') {
        'UUID v7 now. [guid]::NewGuid() is v4.'
    }
    if ($Name -in 'Export-Csv', 'ConvertTo-Csv' -and
        (& $on 'NoTypeInformation')) {
        'Warns in 7.7. Remove the switch.'
    }
    if ($Name -eq 'Export-Csv' -and (& $on 'Append') -and
        (& $on 'NoHeader')) {
        'Throws in 7.7. Drop -NoHeader.'
    }
    if ($Name -in $formats) {
        $value = $Params['Property'] ?? $Positional[0]
        if ($value -is [VariableExpressionAst]) {
            'Throws if the value is null or empty.'
        }
        if ($Params.ContainsKey('ExcludeProperty')) { '7.7 only.' }
    }
    if ($Name -eq 'Get-ChildItem' -and (& $on 'Name') -and
        (& $on 'Recurse') -and $Text.Contains('*')) {
        '-Name now honors -Recurse here.'
    }
    if ($Name -eq 'Join-Path' -and $Params.ContainsKey('Extension')) {
        '7.7 only. 7.6 builds a wrong path.'
    }
    if ($Name -eq 'New-TemporaryDirectory') {
        '7.7 only. Add #Requires.'
    }
    foreach ($key in $Params.Keys) {
        $arg = $Params[$key]
        $names = $fixed[$Name]
        if ($names -and $Defs[$key].SwitchParameter -and $arg -and
            $arg.Extent.Text -ne '$true' -and
            ($names -contains '*' -or $names -contains $key)) {
            "-${key}:value is honored. Test both."
        }
    }
}

Get-ChildItem -Path $Path -Include *.ps1, *.psm1 -Recurse -File |
    ForEach-Object {
        $file = $_
        $errors = $null
        $ast = [Parser]::ParseFile($file.FullName, [ref]$null,
            [ref]$errors)
        if ($errors) { Write-Warning "$($file.Name): parse errors." }
        $commands = $ast.FindAll({ $args[0] -is [CommandAst] }, $true)
        foreach ($command in $commands) {
            $name = $command.GetCommandName() -replace '^.*\\'
            if (-not $name) { continue }
            if ($name -eq '?') { $name = 'Where-Object' }
            $info = Get-Command $name -ErrorAction Ignore
            if ($info -is [AliasInfo]) { $info = $info.ResolvedCommand }
            if ($info) { $name = $info.Name }
            $defs = @{}
            if ($info.Parameters) { $defs = $info.Parameters }

            $params = @{}
            $positional = @()
            $items = @($command.CommandElements | Select-Object -Skip 1)
            for ($i = 0; $i -lt $items.Count; $i++) {
                $item = $items[$i]
                if ($item -isnot [CommandParameterAst]) {
                    $positional += $item
                    continue
                }
                $key = $item.ParameterName
                $match = @($defs.Keys -like "$key*")
                if ($defs.ContainsKey($key)) { $match = @($key) }
                if ($match.Count -eq 1) { $key = $match[0] }
                $arg = $item.Argument
                $isSwitch = $defs[$key].SwitchParameter
                if (-not $arg -and -not $isSwitch -and
                    $items[$i + 1] -and
                    $items[$i + 1] -isnot [CommandParameterAst]) {
                    $arg = $items[++$i]
                }
                $params[$key] = $arg
            }
            $notes = Get-Note -Name $name -Defs $defs -Params $params `
                -Positional $positional -Text $command.Extent.Text
            foreach ($note in $notes) {
                [pscustomobject]@{
                    File    = $file.Name
                    Line    = $command.Extent.StartLineNumber
                    Command = $name
                    Note    = $note
                }
            }
        }
    }
