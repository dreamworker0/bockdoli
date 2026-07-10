"""
pattern.xlsx -> patterns.js 자동 생성 스크립트
모든 시트의 모든 패턴을 JS 배열로 변환한다.
"""
import openpyxl
import json
import re

wb = openpyxl.load_workbook('prepare/pattern.xlsx', data_only=True)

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
        return 0
    if isinstance(val, float):
        if val == int(val):
            return int(val)
        return round(val, 1)
    try:
        return int(val)
    except:
        try:
            return float(val)
        except:
            return 0

def cell(ws, r, c):
    return ws.cell(row=r, column=c).value

def cell_str(ws, r, c):
    v = cell(ws, r, c)
    if v is None:
        return ''
    if isinstance(v, float) and v == int(v):
        return str(int(v))
    return str(v).strip()

def make_id(sheet_name, pattern_title, idx):
    """패턴 ID 생성"""
    # 시트명에서 숫자 추출
    size_match = re.search(r'(\d+)', sheet_name)
    size = size_match.group(1) if size_match else ''
    
    # 카테고리 접두사
    if '장애' in sheet_name:
        prefix = 'dc'
    elif '아동' in sheet_name:
        prefix = 'cc'
    elif sheet_name == '조만야':
        prefix = 'jmy'
    elif sheet_name == '주야':
        prefix = 'jy'
    elif '당직' in sheet_name:
        prefix = 'etc'
    else:
        prefix = ''
    
    # 안 번호 추출
    an_match = re.search(r'(\d[\-\d]*)\s*안', pattern_title)
    an = an_match.group(1) if an_match else str(idx)
    
    if prefix:
        return f'{prefix}-{size}p-{an}'.lower().replace(' ', '-')
    else:
        return f'{size}p-{an}'.lower().replace(' ', '-')

def get_category(sheet_name):
    if '장애' in sheet_name:
        return 'disabled_child'
    elif '아동' in sheet_name:
        return 'child_care'
    elif sheet_name in ['조만야', '주야']:
        return 'rotation'
    elif '당직' in sheet_name:
        return 'duty_kitchen_etc'
    else:
        return 'general'

def extract_patterns_standard(ws, sheet_name):
    """5인조~13인조 시트에서 구조화된 패턴 추출"""
    patterns = []
    max_row = ws.max_row
    
    # '안' 제목 행 찾기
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
        # 줄바꿈, 탭, 연속공백 제거
        pattern_title = re.sub(r'[\n\r\t]+', ' ', pattern_title).strip()
        pattern_title = re.sub(r'\s{2,}', ' ', pattern_title)
        
        # 팀 사이즈 추출
        size_match = re.search(r'(\d+)', sheet_name)
        team_size = int(size_match.group(1)) if size_match else 5
        
        # '종류' 헤더 행 찾기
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
            continue
        
        # 근무 종류 추출
        shift_types = []
        for r in range(header_row + 1, min(next_title, header_row + 20)):
            code_val = cell_str(ws, r, 4)
            start_val = cell(ws, r, 5)
            end_val = cell(ws, r, 6)
            break_val = cell(ws, r, 7)
            work_val = cell(ws, r, 8)
            night_val = cell(ws, r, 9)
            name_val = cell_str(ws, r, 3)
            
            if code_val and start_val is not None and code_val not in ['표기']:
                name = name_val if name_val and name_val not in ['종류'] else ''
                # 이름이 비면 이전 행의 카테고리 사용
                if not name and shift_types:
                    # 주간/야간 구분
                    night_h = fmt_num(night_val) if night_val else 0
                    name = '야간' if night_h > 0 else '주간'
                elif not name:
                    night_h = fmt_num(night_val) if night_val else 0
                    name = '야간' if night_h > 0 else '주간'
                
                st = {
                    'code': code_val,
                    'name': f'{name}({code_val})' if name != code_val else name,
                    'start': fmt_time(start_val),
                    'end': fmt_time(end_val),
                    'breakHours': fmt_num(break_val) if break_val is not None else 0,
                }
                wh = fmt_num(work_val) if work_val is not None else 0
                nh = fmt_num(night_val) if night_val is not None else 0
                if wh:
                    st['workHours'] = wh
                if nh:
                    st['nightHours'] = nh
                shift_types.append(st)
        
        # 배치표 추출
        grid = []
        notes_list = []
        
        for r in range(header_row, min(next_title, header_row + 30)):
            k_val = cell_str(ws, r, 11)
            if not k_val:
                continue
            
            if k_val == '이름':
                continue
            
            if '직원' in k_val:
                row_data = []
                for c in range(12, 19):  # L~R: 일~토
                    row_data.append(cell_str(ws, r, c))
                grid.append(row_data)
        
        # 비고 추출
        for r in range(header_row, min(next_title, header_row + 30)):
            for c in [3, 11]:
                v = cell_str(ws, r, c)
                if v and (v.startswith('*') or v.startswith('※')):
                    if v not in notes_list and len(v) > 3:
                        notes_list.append(v)
        
        # 요일별 배치 요약
        summary = ''
        for r in range(header_row, min(next_title, header_row + 25)):
            k_val = cell_str(ws, r, 11)
            if k_val and '직원' not in k_val and k_val != '이름' and '·' in cell_str(ws, r, 12):
                parts = []
                days = ['일', '월', '화', '수', '목', '금', '토']
                for ci, day in enumerate(days):
                    dv = cell_str(ws, r, 12 + ci)
                    if dv:
                        parts.append(f'{day}({dv})')
                summary = f'{k_val}: {" ".join(parts)}'
                break
        
        pat_id = make_id(sheet_name, pattern_title, idx + 1)
        display_name = f'{sheet_name} {pattern_title}'
        
        notes_text = summary
        if notes_list:
            if notes_text:
                notes_text += ' '
            notes_text += ' / '.join(notes_list)
        
        patterns.append({
            'id': pat_id,
            'name': display_name,
            'category': get_category(sheet_name),
            'teamSize': team_size,
            'shiftTypes': shift_types,
            'grid': grid,
            'notes': notes_text or '',
        })
    
    return patterns

def extract_patterns_multiweek(ws, sheet_name):
    """조만야/주야/장애아동/아동시설 시트에서 다중주차 패턴 추출"""
    patterns = []
    max_row = ws.max_row
    max_col = min(ws.max_column + 1, 65)
    
    # N인조 블록 찾기 (K열=11부터)
    block_info = []
    for r in range(1, max_row + 1):
        for c in range(2, max_col):
            cv = cell_str(ws, r, c)
            if cv and '인조' in cv:
                # 같은 행에 여러 N인조가 있을 수 있음 (가로 병렬)
                # 첫 번째 N인조만 취급하여 블록 시작으로 사용
                block_info.append((r, cv.strip(), c))
                break
    
    # 중복 행 제거 (같은 행에서 여러 N인조)
    seen_rows = set()
    unique_blocks = []
    for r, title, c in block_info:
        if r not in seen_rows:
            seen_rows.add(r)
            unique_blocks.append((r, title, c))
    
    # 가로로 병렬된 패턴 블록 분리
    for bi, (br, btitle, bc) in enumerate(unique_blocks):
        next_br = unique_blocks[bi + 1][0] if bi + 1 < len(unique_blocks) else max_row + 1
        
        # 같은 행에서 가로로 나열된 패턴 변형 식별
        # K열(11) 기준으로 9칸 간격(이름+일~토+구분)으로 배치
        header_row = br + 1  # '이름' 행
        
        # 가로 블록 컬럼 시작 위치 찾기
        col_starts = []
        for c in range(2, max_col):
            hv = cell_str(ws, header_row, c)
            if hv in ['이름', '직원'] or ('이름' in str(hv)):
                col_starts.append(c)
        
        if not col_starts:
            # 이름 행을 못 찾으면 다음 행도 시도
            header_row = br + 2
            for c in range(2, max_col):
                hv = cell_str(ws, header_row, c)
                if hv in ['이름', '직원'] or ('이름' in str(hv)):
                    col_starts.append(c)
        
        if not col_starts:
            continue
        
        # 같은 행에서 N인조 제목들 수집
        variant_titles = []
        for c in col_starts:
            tv = cell_str(ws, br, c)
            if not tv:
                tv = btitle
            variant_titles.append(tv)
        
        # 팀 사이즈 추출
        size_match = re.search(r'(\d+)', btitle)
        team_size = int(size_match.group(1)) if size_match else 5
        
        for vi, col_start in enumerate(col_starts):
            vtitle = variant_titles[vi] if vi < len(variant_titles) else btitle
            
            # 부가 정보 (제목 옆 셀)
            extra = cell_str(ws, br, col_start + 1)
            if extra and extra not in ['이름'] and '일' not in extra:
                vtitle += f' {extra}'
            
            # 직원 데이터 추출
            grid = []
            for r in range(header_row + 1, min(next_br, header_row + team_size + 5)):
                emp_name = cell_str(ws, r, col_start)
                if not emp_name:
                    continue
                if '직원' in emp_name or '팀원' in emp_name or '팀장' in emp_name:
                    row_data = []
                    for dc in range(1, 8):  # 일~토 (7일)
                        row_data.append(cell_str(ws, r, col_start + dc))
                    grid.append(row_data)
                elif '주기' in cell_str(ws, header_row, col_start + 1):
                    # 개별형: 주기|1일차~N일차
                    row_data = []
                    cycle = cell_str(ws, r, col_start + 1)  # 주기
                    for dc in range(2, 9):
                        dv = cell_str(ws, r, col_start + dc)
                        if dv:
                            row_data.append(dv)
                    if not row_data:
                        continue
                    # 7일로 패딩
                    while len(row_data) < 7:
                        row_data.append('')
                    grid.append(row_data[:7])
            
            if not grid:
                continue
            
            # 비고/요약 추출
            notes_list = []
            for r in range(header_row + 1, min(next_br, header_row + team_size + 10)):
                for check_c in [col_start, col_start + 1]:
                    nv = cell_str(ws, r, check_c)
                    if nv and (nv.startswith('*') or nv.startswith('※')):
                        if nv not in notes_list:
                            notes_list.append(nv)
                    # 요약 (주·야 등 + · 구분)
                    if nv and '·' in nv and '직원' not in nv:
                        if nv not in notes_list:
                            notes_list.append(f'요일별: {nv}')
            
            # 근무종류 추출 (비고에서 시간 정보가 있으면)
            shift_types = extract_shift_types_for_multiweek(ws, br, next_br, sheet_name, col_start)
            
            pat_id = make_id(sheet_name, vtitle, f'{bi+1}-{vi+1}')
            display_name = f'{sheet_name} {vtitle}'
            
            patterns.append({
                'id': pat_id,
                'name': display_name,
                'category': get_category(sheet_name),
                'teamSize': team_size,
                'shiftTypes': shift_types,
                'grid': grid,
                'notes': ' / '.join(notes_list) if notes_list else '',
            })
    
    return patterns

def extract_shift_types_for_multiweek(ws, block_start, block_end, sheet_name, col_start):
    """다중주차 시트에서 근무종류 추출 - 시트별 기본값 사용"""
    if sheet_name == '주야':
        return [
            {'code': '주', 'name': '주간', 'start': '09:00', 'end': '18:00', 'breakHours': 1, 'workHours': 8},
            {'code': '야', 'name': '야간', 'start': '18:00', 'end': '09:00', 'breakHours': 5, 'workHours': 10, 'nightHours': 4},
        ]
    elif sheet_name == '조만야':
        # 비고에서 시간 정보 찾기
        for r in range(block_start, min(block_end, block_start + 30)):
            for c in range(col_start, min(col_start + 20, 65)):
                cv = cell_str(ws, r, c)
                # "조 8:00~18:00 / 만 10:00~20:00 / 야 20:00~8:00" 패턴
                if cv and '조' in cv and '~' in cv and '만' in cv:
                    return parse_shift_from_note(cv)
        return [
            {'code': '조', 'name': '조근', 'start': '07:00', 'end': '16:00', 'breakHours': 1, 'workHours': 8},
            {'code': '주', 'name': '주간', 'start': '09:00', 'end': '18:00', 'breakHours': 1, 'workHours': 8},
            {'code': '만', 'name': '만근', 'start': '12:00', 'end': '21:00', 'breakHours': 1, 'workHours': 8},
            {'code': '야', 'name': '야간', 'start': '18:00', 'end': '09:00', 'breakHours': 5, 'workHours': 10, 'nightHours': 4},
        ]
    elif '장애' in sheet_name:
        return [
            {'code': '조', 'name': '조근', 'start': '07:00', 'end': '16:00', 'breakHours': 1, 'workHours': 8},
            {'code': '종', 'name': '종일', 'start': '09:30', 'end': '21:00', 'breakHours': 1, 'workHours': 10.5},
            {'code': '만', 'name': '만근', 'start': '12:00', 'end': '21:00', 'breakHours': 1, 'workHours': 8},
            {'code': '야', 'name': '야간', 'start': '21:00', 'end': '09:30', 'breakHours': 2, 'workHours': 10.5, 'nightHours': 7},
        ]
    elif '아동' in sheet_name:
        return [
            {'code': '조', 'name': '조근', 'start': '07:00', 'end': '16:00', 'breakHours': 1, 'workHours': 8},
            {'code': '주', 'name': '주간', 'start': '09:00', 'end': '18:00', 'breakHours': 1, 'workHours': 8},
            {'code': '만', 'name': '만근', 'start': '12:00', 'end': '21:00', 'breakHours': 1, 'workHours': 8},
            {'code': '야', 'name': '야간', 'start': '21:00', 'end': '09:30', 'breakHours': 2, 'workHours': 10.5, 'nightHours': 7},
        ]
    return []

def parse_shift_from_note(note):
    """비고에서 근무종류 파싱: '조 8:00~18:00 / 만 10:00~20:00 / 야 20:00~8:00(휴5, 실 근로 7시간)'"""
    shifts = []
    parts = note.split('/')
    for part in parts:
        part = part.strip()
        m = re.match(r'(\S+)\s+(\d{1,2}:\d{2})~(\d{1,2}:\d{2})', part)
        if m:
            code = m.group(1)
            start = m.group(2)
            end = m.group(3)
            # 패딩
            if len(start) == 4:
                start = '0' + start
            if len(end) == 4:
                end = '0' + end
            
            brk = 1
            brk_m = re.search(r'휴(\d+)', part)
            if brk_m:
                brk = int(brk_m.group(1))
            
            wh = 8
            wh_m = re.search(r'실\s*근로\s*(\d+)', part)
            if wh_m:
                wh = int(wh_m.group(1))
            
            shifts.append({
                'code': code,
                'name': code,
                'start': start,
                'end': end,
                'breakHours': brk,
                'workHours': wh,
            })
    return shifts

def extract_duty_kitchen(ws, sheet_name):
    """당직.주방.기타 시트 추출"""
    patterns = []
    max_row = ws.max_row
    
    # 섹션 찾기: "1. 당직", "2. 위생원", "3. 행정직", "4. 주방", "5. 팀장", "6. 기타"
    sections = []
    for r in range(1, max_row + 1):
        cv = cell_str(ws, r, 2)
        if cv and re.match(r'^\d+\.', cv):
            sections.append((r, cv.strip()))
    
    for si, (sr, stitle) in enumerate(sections):
        next_sr = sections[si + 1][0] if si + 1 < len(sections) else max_row + 1
        
        # 각 섹션 내 배치표 찾기
        for r in range(sr, min(next_sr, max_row + 1)):
            name_v = cell_str(ws, r, 2)
            if name_v in ['이름']:
                # 배치표 시작
                grid = []
                for dr in range(r + 1, min(next_sr, r + 20)):
                    emp = cell_str(ws, dr, 2)
                    if not emp or emp.startswith('※') or emp.startswith('*'):
                        # 비고 시작 = 배치 끝
                        if emp and (emp.startswith('※') or emp.startswith('*')):
                            continue
                        if not emp:
                            continue
                    if '이름' in emp or '날짜' in emp or '요일' in emp:
                        continue
                    if emp:
                        row_data = []
                        for c in range(3, 10):  # C~I: 일~토
                            row_data.append(cell_str(ws, dr, c))
                        grid.append(row_data)
                
                if grid:
                    team_size = len(grid)
                    pat_id = f'etc-{stitle.replace(".", "").replace(" ", "-").lower()}-{r}'
                    
                    patterns.append({
                        'id': pat_id,
                        'name': f'당직·주방·기타 {stitle}',
                        'category': 'duty_kitchen_etc',
                        'teamSize': team_size,
                        'shiftTypes': [],  # 당직/주방은 특수
                        'grid': grid,
                        'notes': stitle,
                    })
    
    return patterns


# ═══════════════════════════════════════════════
#  메인 처리
# ═══════════════════════════════════════════════

all_patterns = []

# 1) 5인조~13인조 (구조화 패턴)
standard_sheets = ['5인조', '6인조', '7인조', '8인조', '9인조',
                   '10인조', '11인조', '12인조', '13인조']
for sn in standard_sheets:
    if sn in wb.sheetnames:
        pats = extract_patterns_standard(wb[sn], sn)
        print(f'  {sn}: {len(pats)}개')
        all_patterns.extend(pats)

# 2) 장애아동시설, 아동시설 (다중주차)
special_sheets = ['장애아동시설6~8인조', '아동시설4~6인조']
for sn in special_sheets:
    if sn in wb.sheetnames:
        pats = extract_patterns_multiweek(wb[sn], sn)
        print(f'  {sn}: {len(pats)}개')
        all_patterns.extend(pats)

# 3) 조만야, 주야 (다중주차)
rotation_sheets = ['조만야', '주야']
for sn in rotation_sheets:
    if sn in wb.sheetnames:
        pats = extract_patterns_multiweek(wb[sn], sn)
        print(f'  {sn}: {len(pats)}개')
        all_patterns.extend(pats)

# 4) 당직.주방.기타
if '당직.주방.기타' in wb.sheetnames:
    pats = extract_duty_kitchen(wb['당직.주방.기타'], '당직.주방.기타')
    print(f'  당직.주방.기타: {len(pats)}개')
    all_patterns.extend(pats)

# ═══════════════════════════════════════════════
#  중복 ID 해결
# ═══════════════════════════════════════════════
seen_ids = {}
for pat in all_patterns:
    pid = pat['id']
    if pid in seen_ids:
        seen_ids[pid] += 1
        pat['id'] = f'{pid}-v{seen_ids[pid]}'
    else:
        seen_ids[pid] = 1

# 첫 번째 등장도 v1로 갱신 (중복이 있었던 경우만)
for pat in all_patterns:
    base = pat['id'].replace('-v1', '').split('-v')[0] if '-v' in pat['id'] else pat['id']
    if base in seen_ids and seen_ids[base] > 1 and '-v' not in pat['id']:
        pat['id'] = f'{base}-v1'

# ═══════════════════════════════════════════════
#  JS 파일 생성
# ═══════════════════════════════════════════════

def to_js_shift(s):
    parts = [f"code: '{s['code']}'", f"name: '{s['name']}'", 
             f"start: '{s['start']}'", f"end: '{s['end']}'",
             f"breakHours: {s['breakHours']}"]
    if s.get('workHours'):
        parts.append(f"workHours: {s['workHours']}")
    if s.get('nightHours'):
        parts.append(f"nightHours: {s['nightHours']}")
    return '{ ' + ', '.join(parts) + ' }'

def to_js_grid_row(row):
    cells = ', '.join(f"'{c}'" for c in row)
    return f'            [{cells}],'

lines = []
lines.append('/**')
lines.append(' * 복돌이2 — 패턴 템플릿 데이터')
lines.append(' *')
lines.append(' * pattern.xlsx 기반 자동 생성 (generate_patterns_js.py)')
lines.append(' * ')
lines.append(' * 구조:')
lines.append(' * - id: 고유 식별자')
lines.append(' * - name: 표시 이름')
lines.append(" * - category: 분류 (general/disabled_child/child_care/rotation/duty_kitchen_etc)")
lines.append(' * - teamSize: 팀 인원 수')
lines.append(' * - shiftTypes: 이 패턴에서 사용하는 근무종류 정의')
lines.append(' * - grid: [직원][요일] 배열 (일~토)')
lines.append(' */')
lines.append('')
lines.append('const patternTemplates = [')

# 시트별로 그룹핑하며 출력
current_sheet = ''
for pat in all_patterns:
    # 시트 그룹 주석
    sheet_prefix = pat['name'].split(' ')[0]
    if sheet_prefix != current_sheet:
        current_sheet = sheet_prefix
        lines.append(f'    // {"─"*40}')
        lines.append(f'    //  {current_sheet}')
        lines.append(f'    // {"─"*40}')
    
    lines.append('    {')
    safe_id = pat['id'].replace("'", '')
    safe_name = re.sub(r'[\n\r\t]+', ' ', pat['name']).replace("'", "\\'")
    safe_name = re.sub(r'\s{2,}', ' ', safe_name).strip()
    lines.append(f"        id: '{safe_id}',")
    lines.append(f"        name: '{safe_name}',")
    lines.append(f"        category: '{pat['category']}',")
    lines.append(f"        teamSize: {pat['teamSize']},")
    
    # shiftTypes
    if pat['shiftTypes']:
        lines.append('        shiftTypes: [')
        for st in pat['shiftTypes']:
            lines.append(f'            {to_js_shift(st)},')
        lines.append('        ],')
    else:
        lines.append('        shiftTypes: [],')
    
    # grid
    lines.append('        grid: [')
    lines.append('            // [일, 월, 화, 수, 목, 금, 토]')
    for row in pat['grid']:
        lines.append(to_js_grid_row(row))
    lines.append('        ],')
    
    # notes
    notes_raw = pat['notes'] if pat['notes'] else ''
    notes_escaped = re.sub(r'[\n\r\t]+', ' ', notes_raw).replace("'", "\\'")
    notes_escaped = re.sub(r'\s{2,}', ' ', notes_escaped).strip()
    lines.append(f"        notes: '{notes_escaped}',")
    lines.append('    },')

lines.append('];')
lines.append('')
lines.append('/**')
lines.append(' * 카테고리별 패턴 그룹 반환')
lines.append(' */')
lines.append('export function getPatternsByCategory() {')
lines.append('    const categories = {')
lines.append("        general: { label: '일반 교대근무', patterns: [] },")
lines.append("        disabled_child: { label: '장애아동시설', patterns: [] },")
lines.append("        child_care: { label: '아동양육시설', patterns: [] },")
lines.append("        rotation: { label: '순환패턴 참고', patterns: [] },")
lines.append("        duty_kitchen_etc: { label: '당직·주방·기타', patterns: [] },")
lines.append('    };')
lines.append('')
lines.append('    patternTemplates.forEach(p => {')
lines.append('        if (categories[p.category]) {')
lines.append('            categories[p.category].patterns.push(p);')
lines.append('        }')
lines.append('    });')
lines.append('')
lines.append('    return categories;')
lines.append('}')
lines.append('')
lines.append('/**')
lines.append(' * 팀 인원수에 맞는 패턴 필터')
lines.append(' */')
lines.append('export function getPatternsForTeamSize(size) {')
lines.append('    return patternTemplates.filter(p => p.teamSize === size);')
lines.append('}')
lines.append('')
lines.append('/**')
lines.append(' * ID로 패턴 검색')
lines.append(' */')
lines.append('export function getPatternById(id) {')
lines.append('    return patternTemplates.find(p => p.id === id) || null;')
lines.append('}')
lines.append('')
lines.append('export default patternTemplates;')

# 파일 쓰기
with open('src/data/patterns.js', 'w', encoding='utf-8') as f:
    f.write('\n'.join(lines))

print(f'\n완료! 총 {len(all_patterns)}개 패턴, {len(lines)}줄 생성됨.')
print(f'  → src/data/patterns.js')
