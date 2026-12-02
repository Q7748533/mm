# 用 Wikipedia 的保护状态做漂移预警。
# Wikipedia 不是权威源，但如果它显示的状态与本地快照不一致，
# 说明 IUCN 很可能已经重新评估，需要人工去官方页面核实。
#
# 用法：在项目根目录运行
#   powershell -ExecutionPolicy Bypass -File tools/refresh-iucn.ps1

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$root = Split-Path -Parent $PSScriptRoot
$iucn = Get-Content (Join-Path $root 'data\iucn.json') -Raw -Encoding utf8 | ConvertFrom-Json
$species = Get-Content (Join-Path $root 'data\species.json') -Raw -Encoding utf8 | ConvertFrom-Json

Write-Output ""
Write-Output ("快照抓取日期: " + $iucn.fetched)
$fetched = [datetime]::ParseExact($iucn.fetched, 'yyyy-MM-dd', $null)
$days = [int]((Get-Date) - $fetched).TotalDays
Write-Output ("距今: $days 天")
Write-Output ""

$drift = 0
$checked = 0

foreach ($s in $species.species) {
    $ref = $iucn.species.($s.slug)
    if (-not $ref) {
        Write-Output ("SKIP  " + $s.slug + "  快照中无此物种")
        continue
    }

    $page = $s.name -replace ' ', '_'
    $url = "https://en.wikipedia.org/w/api.php?action=parse&page=$page&prop=wikitext&format=json&formatversion=2"

    try {
        $r = Invoke-RestMethod $url -TimeoutSec 30 -UserAgent "worldmammals/1.0 (hello@worldmammals.com)"
        $wt = $r.parse.wikitext
        $m = [regex]::Match($wt, 'status\s*=\s*([A-Z]{2})\b')
        $wp = if ($m.Success) { $m.Groups[1].Value } else { '?' }
        $checked++

        if ($wp -eq $ref.category) {
            Write-Output ("OK    " + $s.slug.PadRight(24) + " 快照=" + $ref.category + "  Wikipedia=" + $wp)
        } else {
            $drift++
            Write-Output ("DRIFT " + $s.slug.PadRight(24) + " 快照=" + $ref.category + "  Wikipedia=" + $wp + "  ← 需核实")
            Write-Output ("       官方页面: " + $ref.url)
        }
    }
    catch {
        Write-Output ("ERR   " + $s.slug + "  " + $_.Exception.Message)
    }
}

Write-Output ""
Write-Output ("比对 $checked 个，发现 $drift 处漂移")

if ($drift -gt 0) {
    Write-Output ""
    Write-Output "处理方式："
    Write-Output "  1. 打开上面列出的官方页面，确认最新等级和评估日期"
    Write-Output "  2. 更新 data/iucn.json 中对应物种的 category / criteria / assessed / published"
    Write-Output "  3. 把 fetched 字段改成今天的日期"
    Write-Output "  4. 重新运行 npm run build"
}
