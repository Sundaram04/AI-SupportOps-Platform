[CmdletBinding()]
param(
    [ValidateSet('Initialize','Provision','Start','Credentials','Status','Verify','Seed','Stop','SetGemini','Restart','CheckHarbor')]
    [string]$Action='Status',
    [ValidateSet('pilot.admin','pilot.support','pilot.requester','pilot.tester','pilot.release','pilot.auditor','supportops_app','supportops_bootstrap')]
    [string]$Account='pilot.admin',
    [string]$JdkHome
)
# Only Harbor Checkout can use the optional local Gemini credential.
Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
if ($env:OS -ne 'Windows_NT') { throw 'Windows DPAPI is required.' }
Add-Type -AssemblyName System.Security
$privateRoot=Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'AI-SupportOps-Platform'
$directory=Join-Path $privateRoot 'pilot'
$file=Join-Path $directory 'credentials.dpapi'
$roles=@('admin','support','requester','tester','release','auditor')
$container='ai-supportops-pilot-postgres'
$volume='ai-supportops-pilot-pgdata'
$image='postgres:17.9-bookworm'
$database='supportops_pilot'
$databasePort=15432
$webPort=8096
$tools=Join-Path $PSScriptRoot 'tools'
$jar=Join-Path $PSScriptRoot 'backend\target\supportops-0.1.0.jar'
$psql=Join-Path $env:ProgramFiles 'PostgreSQL\18\bin\psql.exe'

function New-PilotSecret {
    $bytes=New-Object byte[] 32
    $random=[Security.Cryptography.RandomNumberGenerator]::Create()
    try {
        $random.GetBytes($bytes)
        return [Convert]::ToBase64String($bytes).TrimEnd('=').Replace('+','-').Replace('/','_')
    } finally { $random.Dispose(); [Array]::Clear($bytes,0,$bytes.Length) }
}

function Read-PilotVault {
    if (-not (Test-Path -LiteralPath $file -PathType Leaf)) { throw 'Run .\Pilot.ps1 -Action Initialize first.' }
    $plain=[Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($file),$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)
    try { return ([Text.Encoding]::UTF8.GetString($plain) | ConvertFrom-Json) }
    finally { [Array]::Clear($plain,0,$plain.Length) }
}

function Initialize-PilotVault {
    if (Test-Path -LiteralPath $file) { throw 'The pilot already has credentials. Existing values will not be overwritten.' }
    foreach ($folder in @($privateRoot,$directory)) {
        $info=[IO.Directory]::CreateDirectory($folder)
        if ($info.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Refusing a reparse point.' }
    }
    $acl=Get-Acl -LiteralPath $directory
    $acl.SetAccessRuleProtection($true,$false)
    $sid=[Security.Principal.WindowsIdentity]::GetCurrent().User
    $rule=[Security.AccessControl.FileSystemAccessRule]::new($sid,'FullControl','ContainerInherit, ObjectInherit','None','Allow')
    $acl.SetAccessRule($rule)
    Set-Acl -LiteralPath $directory -AclObject $acl
    $new=[ordered]@{instance=[Guid]::NewGuid().ToString('N'); passwords=[ordered]@{}}
    foreach ($role in $roles) { $new.passwords["pilot.$role"]=New-PilotSecret }
    $new.passwords['supportops_bootstrap']=New-PilotSecret
    $new.passwords['supportops_app']=New-PilotSecret
    $plain=[Text.Encoding]::UTF8.GetBytes(($new | ConvertTo-Json -Compress -Depth 4))
    try {
        $cipher=[Security.Cryptography.ProtectedData]::Protect($plain,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)
        $stream=[IO.File]::Open($file,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
        try { $stream.Write($cipher,0,$cipher.Length) } finally { $stream.Dispose() }
    } finally { [Array]::Clear($plain,0,$plain.Length) }
    $check=Read-PilotVault
    foreach ($name in $new.passwords.Keys) {
        if ($new.passwords[$name] -cne $check.passwords.$name) {throw 'Credential verification failed.'}
    }
    Write-Output 'Created and verified 6 local role passwords and 2 PostgreSQL passwords. Stored with Windows current-user DPAPI.'
}

function Show-PilotCredential {
    # Explicit user action only. No password is written to output, history or a file.
    Add-Type -AssemblyName System.Windows.Forms
    $form=New-Object Windows.Forms.Form
    $form.Text='SupportOps local pilot'
    $form.Width=565; $form.Height=216; $form.StartPosition='CenterScreen'
    $label=New-Object Windows.Forms.Label
    $label.Text='Local PostgreSQL pilot only. Pick the same account in the sign-in screen.'
    $label.SetBounds(16,12,522,22)
    $picker=New-Object Windows.Forms.ComboBox
    $picker.DropDownStyle='DropDownList'
    $picker.SetBounds(16,38,514,30)
    if ($Account -like 'pilot.*') {
        foreach($role in $roles){[void]$picker.Items.Add("pilot.$role")}
    } else {[void]$picker.Items.Add($Account)}
    $picker.SelectedItem=$Account
    $value=New-Object Windows.Forms.TextBox
    $value.SetBounds(16,76,514,30)
    $value.ReadOnly=$true; $value.UseSystemPasswordChar=$true
    $value.Text=$vault.passwords.$Account
    $reveal=New-Object Windows.Forms.CheckBox
    $reveal.Text='Show password';$reveal.SetBounds(16,114,245,32)
    $reveal.Add_CheckedChanged({$value.UseSystemPasswordChar= -not $reveal.Checked})
    $picker.Add_SelectedIndexChanged({
        $reveal.Checked=$false
        $selected=[string]$picker.SelectedItem
        $value.Text=$vault.passwords.$selected
    })
    $form.Add_Deactivate({ $reveal.Checked=$false })
    $close=New-Object Windows.Forms.Button
    $close.Text='Close';$close.SetBounds(422,114,108,32)
    $close.Add_Click({$form.Close()})
    $form.Controls.AddRange(@($label,$picker,$value,$reveal,$close))
    try { [void]$form.ShowDialog() } finally { $value.Clear();$form.Dispose() }
}

if ($Action -eq 'Initialize') { Initialize-PilotVault; return }
$vault=Read-PilotVault

$geminiFile=Join-Path $directory 'harbor-gemini.dpapi'
function Read-HarborModelKey([string]$Path=$geminiFile) {
    $secret=[Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($Path),$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)
    try {return [Text.Encoding]::UTF8.GetString($secret)} finally {[Array]::Clear($secret,0,$secret.Length)}
}
function Save-HarborModelKey([string]$Value) {
    $pending=Join-Path $directory ([guid]::NewGuid().ToString('N')+'.dpapi')
    $raw=[Text.Encoding]::UTF8.GetBytes($Value)
    try {
        $blob=[Security.Cryptography.ProtectedData]::Protect($raw,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser)
        [IO.File]::WriteAllBytes($pending,$blob)
        if ((Read-HarborModelKey -Path $pending) -cne $Value) {throw 'Encrypted credential verification failed.'}
        if (Test-Path -LiteralPath $geminiFile -PathType Leaf) {
            # PowerShell converts $null to an empty path for File.Replace's string parameter.
            [IO.File]::Replace($pending,$geminiFile,[NullString]::Value)
        } else {
            [IO.File]::Move($pending,$geminiFile)
        }
    } finally {
        [Array]::Clear($raw,0,$raw.Length)
        if ([IO.File]::Exists($pending)) { [IO.File]::Delete($pending) }
    }
}
if ($Action -eq 'SetGemini') {
    if([Console]::IsInputRedirected){throw 'Run this action in a private terminal.'}
    $secret=Read-Host 'Gemini API key for Harbor Checkout' -AsSecureString
    try {
        if ($secret.Length -lt 20) {throw 'The credential is incomplete.'}
        $credentials=[Net.NetworkCredential]::new('harbor',$secret)
        $credentialValue=$credentials.Password.Trim()
        $oldProgress=$ProgressPreference
        try {
            $ProgressPreference='SilentlyContinue'
            $metadata=Invoke-RestMethod -Uri 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000' -Headers @{'x-goog-api-key'=$credentialValue} -Method Get -MaximumRedirection 0 -TimeoutSec 30
            $usable=@($metadata.models | Where-Object {$_.name -eq 'models/gemini-3.5-flash-lite' -and $_.supportedGenerationMethods -contains 'generateContent'})
        } catch {throw 'Gemini rejected the catalog check or Google could not be reached. Existing settings were preserved.'}
        finally {$ProgressPreference=$oldProgress}
        if ($usable.Count -eq 0) {throw 'The configured model is unavailable for this account.'}
        Save-HarborModelKey -Value $credentialValue
        if ((Read-HarborModelKey) -cne $credentialValue){throw 'Encrypted credential verification failed.'}
        Write-Output 'Gemini model access verified. Encrypted key saved for Harbor Checkout. Restart the pilot to apply.'
    } finally { $secret.Dispose(); $credentials=$null; $credentialValue=$null }
    return
}

if ($Action -eq 'Credentials') { Show-PilotCredential; return }

function Confirm-PilotDocker {
    if ($env:DOCKER_HOST) { throw 'This script only runs against a local Docker Desktop named pipe.' }
    $context=docker context show
    if ($LASTEXITCODE -ne 0 -or $context -notin @('desktop-linux','default')) { throw 'Use a local Docker Desktop context.' }
    $endpoint=docker context inspect $context --format '{{.Endpoints.docker.Host}}'
    if ($LASTEXITCODE -ne 0 -or $endpoint -notlike 'npipe:*') {throw 'Not a local engine.'}
    $script:tag="io.supportops.pilot=$($vault.instance)"
    $script:owned=@(docker container ls -a --filter "label=$script:tag" --format '{{.Names}}')
    if ($LASTEXITCODE -ne 0) { throw 'Start Docker Desktop first.' }
}

function Invoke-PilotSql([string]$Statement,[switch]$Bootstrap) {
    $login=if($Bootstrap){'supportops_bootstrap'}else{'supportops_app'}
    $spec=[Diagnostics.ProcessStartInfo]::new()
    $spec.FileName=$psql
    $spec.Arguments="-qAtX -w -v ON_ERROR_STOP=1 -h 127.0.0.1 -p $databasePort -U $login -d $database"
    $spec.UseShellExecute=$false; $spec.CreateNoWindow=$true
    $spec.RedirectStandardInput=$true; $spec.RedirectStandardOutput=$true; $spec.RedirectStandardError=$true
    foreach ($key in @($spec.EnvironmentVariables.Keys)) { if ($key -like 'PG*') { $spec.EnvironmentVariables.Remove($key) } }
    $spec.EnvironmentVariables['PGPASSWORD']=$vault.passwords.$login
    $spec.EnvironmentVariables['PGCONNECT_TIMEOUT']='4'
    $spec.EnvironmentVariables['PGSSLMODE']='disable'
    $process=[Diagnostics.Process]::Start($spec)
    try {
        $stdout=$process.StandardOutput.ReadToEndAsync()
        $stderr=$process.StandardError.ReadToEndAsync()
        $process.StandardInput.WriteLine($Statement);$process.StandardInput.Close()
        $process.WaitForExit()
        if ($process.ExitCode -ne 0) {
            # SQL can contain the new password. Do not echo raw server diagnostics.
            $issue=if($stderr.Result -match 'password authentication failed'){'authentication'}elseif($stderr.Result -match 'connection refused|could not connect|timeout expired'){'connection'}else{'schema or role setup'}
            throw "Pilot PostgreSQL error during $issue."
        }
        return $stdout.Result.Trim()
    } finally { $process.Dispose() }
}

function Confirm-PilotDatabase {
    $state=Invoke-PilotSql @'
SELECT current_user,current_database(),r.rolsuper,r.rolcreatedb,r.rolcreaterole,
       has_schema_privilege(current_user,'public','CREATE'),
       has_table_privilege(current_user,'workspaces','UPDATE'),
       has_table_privilege(current_user,'activity','INSERT'),
       has_table_privilege(current_user,'activity','DELETE')
FROM pg_roles r WHERE r.rolname=current_user;
'@
    if ($state -cne 'supportops_app|supportops_pilot|f|f|f|f|t|t|f') {throw 'Unexpected pilot database permissions.'}
    Write-Output 'Verified supportops_app on supportops_pilot. No superuser, database creation, role creation, public schema DDL or audit deletion.'
}

function Start-PilotDatabase([switch]$Create) {
    Confirm-PilotDocker
    if ($owned -contains $container) {
        $running=docker inspect --format '{{.State.Running}}' $container
        if ($running -ne 'true') { docker start $container | Out-Null; if($LASTEXITCODE){throw 'Database start failed.'} }
    } elseif ($Create) {
        $names=@(docker container ls -a --format '{{.Names}}')
        $volumes=@(docker volume ls --format '{{.Name}}')
        if ($names -contains $container -or $volumes -contains $volume) { throw 'Resource name already in use. No existing resources will be replaced.' }
        $imageId=docker image inspect $image --format '{{.Id}}'
        if ($LASTEXITCODE -ne 0 -or $imageId -notmatch '^sha256:[a-f0-9]{64}$') {throw 'Local PostgreSQL image is missing.'}
        docker volume create --label $tag $volume | Out-Null
        if ($LASTEXITCODE) {throw 'Could not create pilot volume.'}
        # A named pipe in tmpfs supplies the initial password to the image. Docker settings contain no passwords.
        $entry='set -eu; if [ ! -s /var/lib/postgresql/data/PG_VERSION ]; then umask 077; mkfifo /run/pilot/password; export POSTGRES_PASSWORD_FILE=/run/pilot/password; fi; exec docker-entrypoint.sh postgres'
        $argsDocker=@('run','--pull=never','-d','--name',$container,'--label',$tag,
            '--publish',("127.0.0.1:$databasePort"+':5432'),'--mount',"type=volume,src=$volume,dst=/var/lib/postgresql/data",
            '--tmpfs','/run/pilot:rw,noexec,nosuid,size=1m','--env','POSTGRES_USER=supportops_bootstrap',
            '--env',"POSTGRES_DB=$database",'--env','POSTGRES_HOST_AUTH_METHOD=scram-sha-256',
            '--env','POSTGRES_INITDB_ARGS=--auth-local=scram-sha-256 --auth-host=scram-sha-256',
            '--entrypoint','bash',$imageId,'-c',$entry)
        docker @argsDocker | Out-Null
        if ($LASTEXITCODE){throw 'Could not create the dedicated pilot container.'}
        $vault.passwords.supportops_bootstrap | docker exec -i $container bash -c 'set -eu; test -p /run/pilot/password; tr -d "\r\n" > /run/pilot/password'
        if ($LASTEXITCODE) {throw 'Initial password handover failed.'}
    } else {throw 'Provision the pilot database first.'}
    $mapping=docker port $container 5432/tcp
    if($mapping -ne "127.0.0.1:$databasePort"){throw 'Unexpected port binding.'}
    for($i=0;$i -lt 30;$i++){
        try {if ((Invoke-PilotSql 'SELECT 1;' -Bootstrap) -eq '1'){return}}catch{if($i -eq 29){throw}}
        Start-Sleep -Seconds 1
    }
    throw 'Local PostgreSQL is unavailable.'
}

if ($Action -eq 'Provision') {
    Start-PilotDatabase -Create
    $ready=Invoke-PilotSql "SELECT count(*) FROM pg_roles WHERE rolname='supportops_app';" -Bootstrap
    if($ready -eq '0'){
        $ddl=Get-Content -LiteralPath (Join-Path $PSScriptRoot 'backend\src\main\resources\schema.sql') -Raw
        $statement=@"
BEGIN;
SET LOCAL log_statement='none';
SET LOCAL log_min_error_statement='panic';
SET LOCAL password_encryption='scram-sha-256';
REVOKE ALL ON DATABASE supportops_pilot FROM PUBLIC;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
CREATE ROLE supportops_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOINHERIT PASSWORD '$($vault.passwords.supportops_app)';
GRANT CONNECT ON DATABASE supportops_pilot TO supportops_app;
GRANT USAGE ON SCHEMA public TO supportops_app;
$ddl
GRANT SELECT, INSERT ON instance_mode,activity,deliveries TO supportops_app;
GRANT SELECT, INSERT, UPDATE ON workspaces TO supportops_app;
GRANT SELECT, INSERT, DELETE ON source_files TO supportops_app;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO supportops_app;
COMMIT;
"@
        [void](Invoke-PilotSql $statement -Bootstrap)
    }
    Confirm-PilotDatabase
    return
}

if ($Action -eq 'Status') {
    Confirm-PilotDocker
    if ($owned -notcontains $container){ Write-Output 'No matching local pilot instance.';return }
    docker container ls -a --filter "label=$tag" --format '{{.Names}} {{.Status}} {{.Ports}}'
    if ((docker inspect --format '{{.State.Running}}' $container) -eq 'true') {Confirm-PilotDatabase}
    return
}

$pilotJar=Join-Path $PSScriptRoot 'backend\target\supportops-pilot-8096.jar'
$pidFile=Join-Path $directory 'server.pid'
function Get-PilotServer {
    if(-not (Test-Path -LiteralPath $pidFile)){return}
    $serverId=[int]([IO.File]::ReadAllText($pidFile))
    $server=Get-CimInstance -ClassName Win32_Process -Filter "ProcessId=$serverId"
    if ($server -and $server.Name -eq 'java.exe' -and $server.CommandLine.Contains($pilotJar) -and $server.CommandLine.Contains('--server.port=8096')) {return $server}
}
if ($Action -eq 'Stop') {
    Confirm-PilotDocker
    $server=Get-PilotServer
    if($server){ Stop-Process -Id $server.ProcessId -ErrorAction Stop }
    if($owned -contains $container){docker stop $container}
    return
}

function Find-PilotJava {
    $choices=@($JdkHome)
    if (-not $JdkHome) {
        $choices+=$env:JAVA_HOME
        foreach($search in @("$env:ProgramFiles\Java\*","$env:ProgramFiles\Eclipse Adoptium\*","$env:ProgramFiles\JetBrains\*\jbr","$HOME\.jdks\*")){
            $choices+=Get-ChildItem -Path $search -Directory -ErrorAction SilentlyContinue | Select-Object -ExpandProperty FullName
        }
    }
    foreach ($candidate in $choices) {
        if ($candidate -and (Test-Path -LiteralPath "$candidate\bin\javac.exe") -and
            (Test-Path -LiteralPath "$candidate\release") -and
            (Select-String -LiteralPath "$candidate\release" -Pattern '^JAVA_VERSION="21(\.|")' -Quiet)) {
            return (Join-Path $candidate 'bin\java.exe')
        }
    }
    throw 'Pass -JdkHome with the path to JDK 21.'
}
if ($Action -in @('Start','Restart')) {
    $currentServer=Get-PilotServer
    if ($currentServer -and $Action -ne 'Restart') {throw 'The local pilot is already running on 8096.'}
    if (-not (Test-Path -LiteralPath $jar)) {throw 'Build the SupportOps JAR first.'}
    Start-PilotDatabase
    Confirm-PilotDatabase
    $java=Find-PilotJava
    $maven=Join-Path $HOME '.m2\repository'
    $crypto=Join-Path $maven 'org\springframework\security\spring-security-crypto\7.1.1\spring-security-crypto-7.1.1.jar'
    $logging=Join-Path $maven 'commons-logging\commons-logging\1.3.6\commons-logging-1.3.6.jar'
    if (-not (Test-Path -LiteralPath $crypto) -or -not (Test-Path -LiteralPath $logging)) {throw 'Missing pilot bcrypt dependencies. See PILOT.md.'}
    $helper=Join-Path $tools 'PilotHashes.java'
    $hashes=@($roles | ForEach-Object { $vault.passwords.("pilot.$_") } | & $java -cp "$crypto;$logging" $helper)
    if ($LASTEXITCODE -ne 0 -or $hashes.Count -ne $roles.Count) {throw 'Failed to generate login hashes.'}
    $users=for ($i=0;$i -lt $roles.Count;$i++) {
        if ($hashes[$i] -notmatch '^\$2[aby]\$12\$[./A-Za-z0-9]{53}$'){throw 'Unexpected bcrypt hash format.'}
        "pilot.$($roles[$i]):$($roles[$i].ToUpperInvariant()):$($hashes[$i])"
    }
    $harborEnabled=Test-Path -LiteralPath $geminiFile -PathType Leaf
    if ($harborEnabled) { $modelCredential=Read-HarborModelKey }
    if ($currentServer) {
        Stop-Process -Id $currentServer.ProcessId -ErrorAction Stop
        Wait-Process -Id $currentServer.ProcessId -Timeout 12 -ErrorAction SilentlyContinue
    }
    Copy-Item -LiteralPath $jar -Destination $pilotJar -Force
    $start=[Diagnostics.ProcessStartInfo]::new()
    $start.FileName=$java
    $start.WorkingDirectory=Join-Path $PSScriptRoot 'backend'
    $start.UseShellExecute=$false; $start.CreateNoWindow=$true
    $start.Arguments='-jar "'+$pilotJar+'" --server.address=127.0.0.1 --server.port=8096 --server.servlet.session.cookie.name=SUPPORTOPSPILOT --spring.sql.init.mode=never --support.demo=false --support.live=false --support.bridge= --support.repo-allow='
    foreach($key in @($start.EnvironmentVariables.Keys)){
        if($key -match '^(SUPPORT_|OPS_BRIDGE|ALLOW_LIVE|GEMINI|GOOGLE_|GITHUB_|SPRING_|DB_|PG|JAVA_TOOL_OPTIONS|JDK_JAVA_OPTIONS|_JAVA_OPTIONS|AZURE_|AWS_)'){$start.EnvironmentVariables.Remove($key)}
    }
    $start.EnvironmentVariables['DB_URL']="jdbc:postgresql://127.0.0.1:$databasePort/$database" + '?sslmode=disable'
    $start.EnvironmentVariables['DB_USER']='supportops_app'
    $start.EnvironmentVariables['DB_PASSWORD']=$vault.passwords.supportops_app
    $start.EnvironmentVariables['SUPPORT_ORG']='SupportOps Local Pilot'
    $start.EnvironmentVariables['SUPPORT_ACCOUNTS']=($users -join ',')
    if ($harborEnabled) {
        $start.Arguments+=' --support.harbor=true --spring.ai.model.chat=google-genai --support.model=google-genai --spring.ai.google.genai.chat.model=gemini-3.5-flash-lite'
        $start.EnvironmentVariables['GEMINI_MODEL']='gemini-3.5-flash-lite'
        $start.EnvironmentVariables['GEMINI_API_KEY']=$modelCredential
    } else {
        $start.Arguments+=' --support.harbor=false --spring.ai.model.chat=none --support.model=none'
    }
    $app=[Diagnostics.Process]::Start($start)
    $start.EnvironmentVariables.Remove('GEMINI_API_KEY')
    $modelCredential=$null
    [IO.File]::WriteAllText($pidFile,$app.Id.ToString())
    Write-Output 'Starting the PostgreSQL-backed pilot at http://127.0.0.1:8096/'
    $app.WaitForExit()
    if ($app.ExitCode -ne 0) {Write-Output 'The local server process stopped.'}
    return
}

if ($Action -in @('Seed','Verify','CheckHarbor')) {
    $server=Get-PilotServer
    if(-not $server){throw 'Start the pilot before verifying accounts.'}
    $listener=Get-NetTCPConnection -LocalPort $webPort -State Listen -ErrorAction Stop
    if ($listener.LocalAddress -ne '127.0.0.1' -or $listener.OwningProcess -ne $server.ProcessId) {throw 'Wrong loopback process. No passwords sent.'}
    $base="http://127.0.0.1:$webPort/api"
    $common=@{TimeoutSec=12;MaximumRedirection=0;ErrorAction='Stop'}
    if ($PSVersionTable.PSVersion.Major -ge 7) {$common.NoProxy=$true}
    if($Action -eq 'CheckHarbor'){
        $info=Invoke-RestMethod -Uri "$base/session" @common
        if($info.demo -or -not $info.harbor -or $info.org -ne 'SupportOps Local Pilot'){throw 'Wrong application. No logins sent.'}
        $loginData=@{}
        foreach($role in @('requester','support','tester','release')){
            $name="pilot.$role"
            $loginData[$name]=$vault.passwords.$name
        }
        $loginData | ConvertTo-Json -Compress | & node.exe (Join-Path $PSScriptRoot 'testing\pilot.mjs')
        $loginData.Clear()
        if ($LASTEXITCODE -ne 0) {throw 'Harbor verification failed.'}
        return
    }
    $checks=if ($Action -eq 'Seed') {@('admin')} else {$roles}
    foreach ($role in $checks) {
        $before=Invoke-RestMethod -Uri "$base/session" -SessionVariable client @common
        if($before.demo -or $before.org -ne 'SupportOps Local Pilot'){throw 'Wrong service identity.'}
        $user="pilot.$role"
        $form=@{username=$user;password=$vault.passwords.$user}
        try {
            $null=Invoke-RestMethod -Method Post -Uri "$base/login" -WebSession $client -Headers @{'X-CSRF-TOKEN'=$before.csrf} -Body $form @common
        } catch {throw "Login failed for $user."}
        $form.Clear()
        $current=Invoke-RestMethod -Uri "$base/session" -WebSession $client @common
        if ($current.username -ne $user -or $current.role -cne $role.ToUpperInvariant()) {throw 'A pilot role did not match.'}
        $projects=Invoke-RestMethod -Uri "$base/projects" -WebSession $client @common
        $auth=@{WebSession=$client;Headers=@{'X-CSRF-TOKEN'=$current.csrf};ContentType='application/json';Method='Post'}
        if ($Action -eq 'Seed') {
            if ($projects.count -ne 0) {throw 'Projects exist. No changes made.'}
            $new=Invoke-RestMethod -Uri "$base/projects" @auth @common -Body '{"name":"Local operations"}'
            $path="$base/projects/$($new.id)"
            $options=@{members=@($roles|ForEach-Object {"pilot.$_"});modelAccess=$false;modelLimit=3;paused=$false}
            $null=Invoke-RestMethod -Uri "$path/settings" @auth @common -Body ($options | ConvertTo-Json -Compress)
            $service=@{name='Pilot reporting';category='Development';provider='Local';release='synthetic-v1';branch='main';repo='';ackMinutes=30;team='Pilot support';channel='Local pilot queue';backup='Pilot admin';backupChannel='Local pilot queue';verified=$false}
            $null=Invoke-RestMethod -Uri "$path/services" @auth @common -Body ($service | ConvertTo-Json -Compress)
            Write-Output 'Created one local workspace and a synthetic service with unverified example contacts.'
        } else {
            if ($projects.count -lt 1){throw 'No pilot project is visible.'}
            $expectsHarbor=(Test-Path -LiteralPath $geminiFile -PathType Leaf)
            if($expectsHarbor -and 'harbor-checkout' -notin @($projects.id)){throw 'Missing Harbor membership.'}
            foreach($project in $projects){
                $visible=Invoke-RestMethod -Uri "$base/projects/$($project.id)" -WebSession $client @common
                if($visible.demo -or $visible.live -or $visible.bridge){throw 'Unexpected external pipeline.'}
                if($expectsHarbor -and $project.id -eq 'harbor-checkout'){
                    if(-not $visible.harbor -or -not $visible.gemini -or -not $visible.project.modelAccess){throw 'Harbor Gemini is disabled.'}
                } elseif($visible.gemini -or $visible.project.modelAccess){throw 'Unexpected model access outside Harbor.'}
            }
            Write-Output "$user login and project restrictions verified."
        }
        $null=Invoke-RestMethod -Uri "$base/logout" @auth @common
    }
    Confirm-PilotDatabase
}
