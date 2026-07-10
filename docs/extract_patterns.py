"""
pattern.xlsx -> pattern_analyze.md 변환 스크립트 (v2)
- 헤더 행 중복 버그 수정
- 요일별 배치 파싱 개선
"""
import openpyxl

TARGET_SHEETS = [
    '5인조', '6인조', '7인조', '8인조', '9인조',
    '10인조', '11인조', '12인조', '13인조',
    '장애아동시설6~8인조', '아동시설4~6인조',
    '조만야', '주야', '당직.주방.기타'
]

wb = openpyxl.load_workbook('prepare/pattern.xlsx', data_only=True)
output = []

def add(text=''):
    output.append(text)

def fmt_time(val):
    if val is None:
        return ''
    if hasattr(val, 'strftime'):
        return val.strftime('%H:%M')
    s = str(val)
    if '1899' in s or '1900' in s:
        parts = s.split(' ')
        if len(parts) > 1:
            return parts[1][:5]
    return s

def fmt_num(val):
    if val is None:
        return ''
    if isinstance(val, float):
        if val == int(val):
            return str(int(val))
        return f'{val:.1f}'
    return str(val)

def cell(ws, r, c):
    return ws.cell(row=r, column=c).value

def cell_str(ws, r, c):
    v = cell(ws, r, c)
    if v is None:
        return ''
    if isinstance(v, float) and v == int(v):
        return str(int(v))
    return str(v).strip()

def find_patterns_in_sheet(ws):
    patterns = []
    max_row = ws.max_row
    
    title_rows = []
    for r in range(1, max_row + 1):
        c_val = cell_str(ws, r, 3)
        if c_val and ('안' in c_val) and (':' in c_val or '：' in c_val):
            title_rows.append(r)
        elif c_val and '주말운영' in c_val:
            title_rows.append(r)
    
    for idx, title_row in enumerate(title_rows):
        next_title = title_rows[idx + 1] if idx + 1 < len(title_rows) else max_row + 1
        
        pattern_title = cell_str(ws, title_row, 3)
        for extra_col in range(4, 10):
            ev = cell_str(ws, title_row, extra_col)
            if ev:
                pattern_title += ' ' + ev
        pattern_title = pattern_title.strip()
        
        # '종류' 헤더가 있는 행 찾기
        header_row = None
        for r in range(title_row, min(next_title, title_row + 10)):
            if cell_str(ws, r, 3) == '종류':
                header_row = r
                break
        
        if header_row is None:
            for r in range(title_row, min(next_title, title_row + 10)):
                k = cell_str(ws, r, 11)
                if k and ('직원' in k or k == '이름'):
                    header_row = r - 1
                    break
        
        if header_row is None:
            patterns.append({
                'title': pattern_title,
                'shifts': [],
                'grid': [],
                'summary': '',
                'notes': [],
                'stats_header': '',
                'stats': []
            })
            continue
        
        # 근무 종류 추출 (헤더 행 자체는 스킵)
        shifts = []
        for r in range(header_row + 1, min(next_title, header_row + 20)):
            name_val = cell_str(ws, r, 3)
            code_val = cell_str(ws, r, 4)
            start_val = cell(ws, r, 5)
            end_val = cell(ws, r, 6)
            break_val = cell(ws, r, 7)
            work_val = cell(ws, r, 8)
            night_val = cell(ws, r, 9)
            
            if name_val in ['주간', '야간'] and code_val and start_val is not None:
                shifts.append({
                    'name': name_val,
                    'code': code_val,
                    'start': fmt_time(start_val),
                    'end': fmt_time(end_val),
                    'break': fmt_num(break_val) if break_val is not None else '',
                    'work': fmt_num(work_val) if work_val is not None else '',
                    'night': fmt_num(night_val) if night_val is not None else ''
                })
            elif code_val and start_val is not None and code_val not in ['표기']:
                shifts.append({
                    'name': name_val if name_val and name_val not in ['종류'] else '',
                    'code': code_val,
                    'start': fmt_time(start_val),
                    'end': fmt_time(end_val),
                    'break': fmt_num(break_val) if break_val is not None else '',
                    'work': fmt_num(work_val) if work_val is not None else '',
                    'night': fmt_num(night_val) if night_val is not None else ''
                })
            # 야간 종류 (C열이 비어있고 D열에 코드가 있는 경우)
            elif not name_val and code_val and start_val is not None and code_val not in ['표기']:
                shifts.append({
                    'name': '',
                    'code': code_val,
                    'start': fmt_time(start_val),
                    'end': fmt_time(end_val),
                    'break': fmt_num(break_val) if break_val is not None else '',
                    'work': fmt_num(work_val) if work_val is not None else '',
                    'night': fmt_num(night_val) if night_val is not None else ''
                })
        
        # 배치표 추출
        grid = []
        summary_line = ''
        
        for r in range(header_row, min(next_title, header_row + 25)):
            k_val = cell_str(ws, r, 11)
            if not k_val:
                continue
            
            if k_val == '이름':
                continue
            
            # 요약 행 (주야, 조만야 등)
            if '직원' not in k_val and k_val != '이름':
                # 실제 배치 수 확인 (L~R열에 '·' 구분된 숫자 패턴이 있는지)
                days_summary = []
                has_dot = False
                for c in range(12, 19):
                    dv = cell_str(ws, r, c)
                    if '·' in dv:
                        has_dot = True
                    days_summary.append(dv)
                if has_dot:
                    summary_line = f"{k_val}: 일({days_summary[0]}) 월({days_summary[1]}) 화({days_summary[2]}) 수({days_summary[3]}) 목({days_summary[4]}) 금({days_summary[5]}) 토({days_summary[6]})"
                continue
            
            if '직원' in k_val:
                emp_row = {
                    'name': k_val,
                    'days': [],
                    'count': cell_str(ws, r, 19),
                    'hours': cell_str(ws, r, 20),
                    'overtime': cell_str(ws, r, 21)
                }
                for c in range(12, 19):  # L~R: 일~토
                    emp_row['days'].append(cell_str(ws, r, c))
                
                # 가산수당 통계 (W~AB열)
                stats_cols = {}
                for label_col, stat_name in [(24, '연장'), (25, '야간'), (26, '휴8'), (27, '휴8+'), (28, '합계')]:
                    sv = cell_str(ws, r, label_col)
                    if sv:
                        stats_cols[stat_name] = sv
                emp_row['stats'] = stats_cols
                grid.append(emp_row)
        
        # 비고 추출
        notes = []
        for r in range(header_row, min(next_title, header_row + 30)):
            for c in [3, 11]:
                v = cell_str(ws, r, c)
                if v and (v.startswith('*') or v.startswith('※')):
                    # 추가 텍스트 결합
                    full_note = v
                    notes.append(full_note)
        
        patterns.append({
            'title': pattern_title,
            'shifts': shifts,
            'grid': grid,
            'summary': summary_line,
            'notes': notes,
            'stats_header': '',
            'stats': []
        })
    
    return patterns

# 메인 처리
add('# 근무 패턴 분석 (pattern.xlsx)')
add('')
add('> 이 문서는 `pattern.xlsx`에서 자동 추출된 데이터입니다.')
add('> 최종 업데이트: 2026-02-18')
add('')

for sheet_name in TARGET_SHEETS:
    if sheet_name not in wb.sheetnames:
        add(f'## ⚠️ 시트 없음: {sheet_name}')
        add('')
        continue
    
    ws = wb[sheet_name]
    add(f'---')
    add(f'')
    add(f'## {sheet_name}')
    add('')
    
    patterns = find_patterns_in_sheet(ws)
    
    if not patterns:
        add('> 다중 주차 가로 병렬 레이아웃 시트입니다. 블록별로 분리하여 raw 데이터를 표시합니다.')
        add('')
        
        # N인조 블록 기반 분리
        block_rows = []
        for r in range(1, ws.max_row + 1):
            for c in range(1, min(ws.max_column + 1, 60)):
                cv = cell_str(ws, r, c)
                if cv and ('인조' in cv or '주방' in cv or '기타' in cv or '팀장' in cv):
                    block_rows.append((r, cv))
                    break
        
        # 각 블록 처리
        if block_rows:
            for bi, (br, btitle) in enumerate(block_rows):
                next_br = block_rows[bi + 1][0] if bi + 1 < len(block_rows) else ws.max_row + 1
                add(f'### {btitle.strip()}')
                add('')
                add('```')
                for r in range(br, min(next_br, ws.max_row + 1)):
                    row_data = []
                    for c in range(1, min(ws.max_column + 1, 65)):
                        row_data.append(cell_str(ws, r, c))
                    # 뒤에서부터 빈칸 제거
                    while row_data and row_data[-1] == '':
                        row_data.pop()
                    if row_data and any(d for d in row_data):
                        add(f'R{r}| {"|".join(row_data)}')
                add('```')
                add('')
        else:
            # 블록을 못 찾으면 전체 dump
            add('```')
            for r in range(1, ws.max_row + 1):
                row_data = []
                for c in range(1, min(ws.max_column + 1, 65)):
                    row_data.append(cell_str(ws, r, c))
                while row_data and row_data[-1] == '':
                    row_data.pop()
                if row_data and any(d for d in row_data):
                    add(f'R{r}| {"|".join(row_data)}')
            add('```')
            add('')
        continue
    
    for pat in patterns:
        add(f'### {pat["title"]}')
        add('')
        
        # 근무 종류표
        if pat['shifts']:
            add('**근무 종류:**')
            add('')
            add('| 종류 | 표기 | 출근 | 퇴근 | 휴게 | 실근로 | 야간 |')
            add('|------|------|------|------|------|--------|------|')
            for s in pat['shifts']:
                add(f'| {s["name"]} | {s["code"]} | {s["start"]} | {s["end"]} | {s["break"]} | {s["work"]} | {s["night"]} |')
            add('')
        
        # 요일별 배치 요약
        if pat.get('summary'):
            add(f'**요일별 배치:** {pat["summary"]}')
            add('')
        
        # 배치표
        if pat['grid']:
            has_stats = any(emp.get('stats') for emp in pat['grid'])
            
            if has_stats:
                add('**배치표 & 가산수당:**')
                add('')
                add('| 이름 | 일 | 월 | 화 | 수 | 목 | 금 | 토 | 횟수 | 시간 | 연장 | 가산-연장 | 가산-야간 | 가산-합계 |')
                add('|------|----|----|----|----|----|----|----|----|------|------|----------|----------|----------|')
                for emp in pat['grid']:
                    days = ' | '.join(d if d else '' for d in emp['days'])
                    st = emp.get('stats', {})
                    add(f'| {emp["name"]} | {days} | {emp["count"]} | {emp["hours"]} | {emp["overtime"]} | {st.get("연장","")} | {st.get("야간","")} | {st.get("합계","")} |')
            else:
                add('**배치표:**')
                add('')
                add('| 이름 | 일 | 월 | 화 | 수 | 목 | 금 | 토 | 횟수 | 시간 | 연장 |')
                add('|------|----|----|----|----|----|----|----|----|------|------|')
                for emp in pat['grid']:
                    days = ' | '.join(d if d else '' for d in emp['days'])
                    add(f'| {emp["name"]} | {days} | {emp["count"]} | {emp["hours"]} | {emp["overtime"]} |')
            add('')
        
        # 비고
        if pat.get('notes'):
            add('**비고:**')
            seen = set()
            for n in pat['notes']:
                if n not in seen and len(n) > 3:
                    seen.add(n)
                    add(f'- {n}')
            add('')

# 파일 쓰기
with open('prepare/pattern_analyze.md', 'w', encoding='utf-8') as f:
    f.write('\n'.join(output))

print(f'완료! 총 {len(output)}줄 생성됨.')

# 시트별 패턴 수 요약
for sheet_name in TARGET_SHEETS:
    if sheet_name in wb.sheetnames:
        ws = wb[sheet_name]
        pats = find_patterns_in_sheet(ws)
        print(f'  {sheet_name}: {len(pats)}개 패턴')
