#!/usr/bin/env python3
"""Refresh cited Maui climate facts. Requires only Python's standard library."""
import json
from collections import defaultdict
from pathlib import Path
from urllib.request import urlopen

root = Path(__file__).resolve().parents[1]
target = root / 'prints/data/maui-climate.json'
data = json.loads(target.read_text())
with urlopen(data['rainSource'], timeout=60) as response:
    normals = sorted(json.load(response), key=lambda r: r['DATE'])
assert [r['DATE'] for r in normals] == [f'{m:02d}' for m in range(1, 13)]
data['rainfall'] = [float(r['MLY-PRCP-NORMAL']) for r in normals]
data['temperatureLow'] = [float(r['MLY-TMIN-NORMAL']) for r in normals]
data['temperatureHigh'] = [float(r['MLY-TMAX-NORMAL']) for r in normals]
data['temperature'] = [round((lo + hi) / 2, 1) for lo, hi in zip(data['temperatureLow'], data['temperatureHigh'])]
with urlopen(data['waves']['source'], timeout=60) as response:
    lines = response.read().decode().splitlines()
months, water, seen = defaultdict(list), [], set()
for line in lines:
    if line.startswith('#'):
        continue
    row = line.split()
    if len(row) < 15:
        continue
    timestamp = tuple(row[:5])
    assert timestamp not in seen, 'Duplicate observation'
    seen.add(timestamp)
    assert row[0] == '2024'
    # NDBC missing values are 99.00 for WVHT and 999.0 for WTMP.
    if 0 <= float(row[8]) < 90:
        months[int(row[1])].append(float(row[8]))
    if -5 < float(row[14]) < 50:
        water.append(float(row[14]))
assert all(len(months[m]) > 1000 for m in range(1, 13)), 'Insufficient monthly coverage'
count = sum(map(len, months.values()))
data['waves'].update(monthlyMeters=[round(sum(months[m]) / len(months[m]), 3) for m in range(1, 13)], monthlySamples=[len(months[m]) for m in range(1, 13)], meanMeters=sum(map(sum, months.values())) / count, coverage=count / (366 * 48), waterC=sum(water) / len(water))
target.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')
pack = root / 'prints/data/maui.json'
if pack.exists():
    maui = json.loads(pack.read_text())
    maui['climate'] = data
    pack.write_text(json.dumps(maui, ensure_ascii=False, separators=(',', ':')))
print(f'Updated Kahului normals and {count:,} Pauwela wave observations (2024).')
