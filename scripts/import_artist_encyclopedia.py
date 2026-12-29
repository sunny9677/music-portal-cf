#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""OMP v5.6 음악사전(아티스트 백과) JSON 검수·등록 스크립트

살랑이·제미나이 등이 제출한 음악사전 JSON(아티스트 1명 = 파일 1개)을 검사하고
Cloudflare D1(music-portal-db) 의 artist_encyclopedia 테이블에 반영한다.

표준 JSON 스키마 (노션 「OMP 음악사전 30명」 작업장 기준)
------------------------------------------------------------
{
  "artist_slug": "michael-jackson",          // artists.artist_slug 와 일치
  "profile_table": [                          // 기본 정보 표 (label/value)
    {"label": "본명", "value": "..."},
    {"label": "공식 링크", "value": [{"text": "공식 사이트", "href": "https://..."}]}
  ],
  "bio_sections": [                           // 본문 섹션 (body 는 문자열 또는 문자열 배열)
    {"heading": "개요", "body": ["문단1", "문단2"]}
  ],
  "discography": [                            // ※ discography_json 키도 허용
    {
      "album": "Thriller", "release_year": 1982, "type": "album",
      "label": "Epic", "description": "...",
      "tracks": ["Wanna Be Startin' Somethin'", ...]      // 문자열 배열 허용
      // 또는 [{"title": "Billie Jean", "track_no": 6, "note": "...", "song_wr_id": 20}]
    }
  ],
  "source_note": "출처 메모"
}

- tracks 가 문자열 배열이면 [{"title": s, "track_no": idx+1}] 로 자동 정규화한다.
- song_wr_id 는 선택값. 없어도 omp.kr 에 등록된 같은 아티스트 곡과 제목이
  정규화 매칭(대소문자·괄호 부제·Official Video·feat. 등 제거)되면 자동으로 /song/:id 링크가 붙는다.
- 나무위키 등 국내 위키 원문 복사 금지. 위키백과 등 공개 팩트를 새로 정리한 문장만 넣는다.

사용법
------
  # 1) 검증만 (기본)
  python3 scripts/import_artist_encyclopedia.py path/to/artist.json
  python3 scripts/import_artist_encyclopedia.py --dir path/to/folder

  # 2) SQL 파일로 내보내기 (D1 콘솔·임시 토큰으로 실행)
  python3 scripts/import_artist_encyclopedia.py --dir path/to/folder --sql work/enc.sql

  # 3) 관리자 API 로 바로 반영 (Cookie: mp_session=... 를 환경변수로 전달)
  OMP_ADMIN_COOKIE='mp_session=...' python3 scripts/import_artist_encyclopedia.py path/to/artist.json \\
      --api https://omp.kr

  # 4) Cloudflare D1 HTTP API 로 바로 반영 (토큰은 환경변수 이름으로만 전달, 출력·기록 안 함)
  OMP_D1_TEMP_TOKEN='...' python3 scripts/import_artist_encyclopedia.py path/to/artist.json \\
      --d1 --token-env OMP_D1_TEMP_TOKEN

종료 코드: 0 = 성공, 1 = 검증 실패 또는 반영 실패
"""
import argparse
import glob
import json
import os
import re
import sys
import urllib.error
import urllib.request

DEFAULT_ACCOUNT = 'a824fa29e2b5d52c610a0a7fc63160dd'
DEFAULT_DB = '5aad9e79-2606-46ea-882d-0cbac1d43f3e'
SLUG_RE = re.compile(r'^[a-z0-9-]{2,60}$')


# ---------------------------------------------------------------- 정규화
def _as_list(v):
    if isinstance(v, list):
        return v
    return []


def normalize_item(raw):
    """API(Worker)의 normalize* 와 같은 규칙으로 정규화하고 오류 목록을 돌려준다."""
    errs, warns = [], []
    if not isinstance(raw, dict):
        return None, ['항목이 JSON 객체가 아닙니다.'], []
    slug = str(raw.get('artist_slug') or raw.get('slug') or '').strip().lower()
    if not SLUG_RE.match(slug):
        errs.append(f"artist_slug 형식 오류: {slug!r} (영문 소문자/숫자/하이픈 2~60자)")

    # profile_table
    profile_table = []
    for i, r in enumerate(_as_list(raw.get('profile_table'))):
        if not isinstance(r, dict):
            errs.append(f'profile_table[{i}] 이 객체가 아닙니다.')
            continue
        label = str(r.get('label') or r.get('key') or '').strip()
        if not label:
            errs.append(f'profile_table[{i}] label 누락')
            continue
        value = r.get('value', r.get('links'))
        if isinstance(value, list):
            norm_v = []
            for x in value:
                if isinstance(x, dict):
                    href = str(x.get('href') or x.get('url') or '').strip()
                    text = str(x.get('text') or x.get('label') or href).strip()
                    if href and not re.match(r'^https?://', href, re.I):
                        errs.append(f'profile_table[{i}] 링크 href 는 http(s) URL 이어야 합니다: {href[:60]}')
                    norm_v.append({'text': text, 'href': href} if href else text)
                else:
                    if str(x).strip():
                        norm_v.append(str(x).strip())
            profile_table.append({'label': label[:60], 'value': norm_v})
        else:
            profile_table.append({'label': label[:60], 'value': '' if value is None else str(value).strip()})

    # bio_sections
    bio_sections = []
    for i, s in enumerate(_as_list(raw.get('bio_sections'))):
        if not isinstance(s, dict):
            errs.append(f'bio_sections[{i}] 이 객체가 아닙니다.')
            continue
        heading = str(s.get('heading') or s.get('title') or '').strip()
        if not heading:
            errs.append(f'bio_sections[{i}] heading 누락')
            continue
        body = s.get('body', s.get('content', s.get('text')))
        if isinstance(body, list):
            paras = [str(p).strip() for p in body if str(p).strip()]
        else:
            paras = [p.strip() for p in re.split(r'\n{2,}', str(body or '')) if p.strip()]
        if not paras:
            warns.append(f'bio_sections[{i}] "{heading}" 본문이 비어 있습니다.')
        bio_sections.append({'id': str(s.get('id') or '').strip()[:40], 'heading': heading[:80], 'body': paras})

    # discography / discography_json 둘 다 허용
    raw_disc = raw.get('discography_json', raw.get('discography', []))
    if 'discography_json' in raw and 'discography' in raw and raw['discography_json'] != raw['discography']:
        warns.append('discography 와 discography_json 이 둘 다 있고 내용이 다릅니다 — discography_json 을 사용합니다.')
    discography = []
    for i, a in enumerate(_as_list(raw_disc)):
        if not isinstance(a, dict):
            errs.append(f'discography[{i}] 가 객체가 아닙니다.')
            continue
        album = str(a.get('album') or a.get('title') or '').strip()
        if not album:
            errs.append(f'discography[{i}] album 누락')
            continue
        tracks_raw = _as_list(a.get('tracks'))
        if not tracks_raw:
            warns.append(f'discography[{i}] "{album}" tracks 가 비어 있습니다.')
        tracks = []
        for j, t in enumerate(tracks_raw):
            if isinstance(t, str):
                title = t.strip()
                if title:
                    tracks.append({'track_no': len(tracks) + 1, 'title': title[:200]})
                continue
            if not isinstance(t, dict):
                errs.append(f'discography[{i}].tracks[{j}] 형식 오류 (문자열 또는 객체)')
                continue
            title = str(t.get('title') or t.get('name') or '').strip()
            if not title:
                errs.append(f'discography[{i}].tracks[{j}] title 누락')
                continue
            rec = {'track_no': int(t['track_no']) if str(t.get('track_no', '')).strip().isdigit() and int(t['track_no']) > 0 else len(tracks) + 1,
                   'title': title[:200]}
            if t.get('note'):
                rec['note'] = str(t['note']).strip()[:240]
            if t.get('song_wr_id') not in (None, ''):
                try:
                    rec['song_wr_id'] = int(t['song_wr_id'])
                except (TypeError, ValueError):
                    errs.append(f'discography[{i}].tracks[{j}] song_wr_id 가 숫자가 아닙니다: {t.get("song_wr_id")!r}')
            tracks.append(rec)
        year = a.get('release_year', a.get('year'))
        try:
            year = int(year) if year not in (None, '') else None
        except (TypeError, ValueError):
            errs.append(f'discography[{i}] release_year 가 숫자가 아닙니다: {year!r}')
            year = None
        discography.append({
            'album': album[:160], 'release_year': year,
            'type': str(a.get('type') or '').strip()[:30],
            'label': str(a.get('label') or '').strip()[:80],
            'description': str(a.get('description') or a.get('desc') or '').strip()[:500],
            'tracks': tracks,
        })

    if not profile_table and not bio_sections and not discography:
        errs.append('profile_table · bio_sections · discography 중 하나 이상이 필요합니다.')

    item = {
        'artist_slug': slug,
        'profile_table': profile_table,
        'bio_sections': bio_sections,
        'discography_json': discography,
        'source_note': str(raw.get('source_note') or '').strip()[:1000],
    }
    return item, errs, warns


# ---------------------------------------------------------------- 출력
def summary(item):
    d = item['discography_json']
    return (f"{item['artist_slug']}: 표 {len(item['profile_table'])}행 · 섹션 {len(item['bio_sections'])}개 · "
            f"앨범 {len(d)}장 · 트랙 {sum(len(a['tracks']) for a in d)}곡 · "
            f"수동 song_wr_id {sum(1 for a in d for t in a['tracks'] if t.get('song_wr_id'))}개")


def sql_quote(s):
    return "'" + str(s).replace("'", "''") + "'"


def to_sql(item):
    pj = json.dumps(item['profile_table'], ensure_ascii=False)
    bj = json.dumps(item['bio_sections'], ensure_ascii=False)
    dj = json.dumps(item['discography_json'], ensure_ascii=False)
    return (
        'INSERT INTO artist_encyclopedia (artist_slug, profile_table, bio_sections, discography_json, source_note, updated_at)\n'
        f"VALUES ({sql_quote(item['artist_slug'])}, {sql_quote(pj)}, {sql_quote(bj)}, {sql_quote(dj)}, {sql_quote(item['source_note'])}, datetime('now'))\n"
        'ON CONFLICT(artist_slug) DO UPDATE SET profile_table=excluded.profile_table, bio_sections=excluded.bio_sections, '
        'discography_json=excluded.discography_json, source_note=excluded.source_note, updated_at=datetime(\'now\');'
    )


# ---------------------------------------------------------------- 반영 경로
def post_json(url, payload, headers):
    req = urllib.request.Request(url, data=json.dumps(payload).encode('utf-8'), method='POST',
                                 headers={'Content-Type': 'application/json', **headers})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.status, json.loads(r.read().decode('utf-8', 'replace'))
    except urllib.error.HTTPError as e:
        raw = e.read().decode('utf-8', 'replace')
        try:
            return e.code, json.loads(raw)
        except Exception:
            return e.code, {'error': raw[:300]}


def push_api(items, base, cookie_env):
    cookie = os.environ.get(cookie_env, '').strip()
    if not cookie:
        raise SystemExit(f'환경변수 {cookie_env} 에 관리자 세션 쿠키(mp_session=...)가 없습니다.')
    status, body = post_json(base.rstrip('/') + '/api/admin/artist-encyclopedia', {'items': items}, {'Cookie': cookie})
    print('API', status, json.dumps(body, ensure_ascii=False)[:1200])
    ok = status == 200 and isinstance(body, dict) and body.get('ok')
    if not ok:
        raise SystemExit(1)


def push_d1(items, token_env, account, db):
    token = os.environ.get(token_env, '').strip()
    if not token:
        raise SystemExit(f'환경변수 {token_env} 에 Cloudflare API 토큰이 없습니다.')
    url = f'https://api.cloudflare.com/client/v4/accounts/{account}/d1/database/{db}/query'
    for it in items:
        st, body = post_json(url, {'sql': to_sql(it)}, {'Authorization': 'Bearer ' + token})
        ok = st == 200 and isinstance(body, dict) and body.get('success')
        print('D1', it['artist_slug'], st, 'OK' if ok else json.dumps(body, ensure_ascii=False)[:500])
        if not ok:
            raise SystemExit(1)


# ---------------------------------------------------------------- main
def collect(paths, dirs):
    files = []
    for p in paths:
        files.append(p)
    for d in dirs:
        files.extend(sorted(f for f in glob.glob(os.path.join(d, '*.json')) if not os.path.basename(f).startswith('_')))
    return files


def main():
    ap = argparse.ArgumentParser(description='OMP 음악사전 JSON 검수·등록')
    ap.add_argument('files', nargs='*', help='아티스트 JSON 파일 경로')
    ap.add_argument('--dir', action='append', default=[], help='JSON 파일이 모인 폴더 (여러 번 지정 가능)')
    ap.add_argument('--sql', help='검증 통과 항목을 INSERT ... ON CONFLICT SQL 파일로 저장')
    ap.add_argument('--api', help='관리자 API 주소 (예: https://omp.kr)')
    ap.add_argument('--cookie-env', default='OMP_ADMIN_COOKIE', help='관리자 세션 쿠키 환경변수 이름')
    ap.add_argument('--d1', action='store_true', help='Cloudflare D1 HTTP API 로 바로 반영')
    ap.add_argument('--token-env', default='OMP_D1_TEMP_TOKEN', help='D1 반영용 Cloudflare API 토큰 환경변수 이름')
    ap.add_argument('--account', default=DEFAULT_ACCOUNT)
    ap.add_argument('--db', default=DEFAULT_DB)
    ap.add_argument('--allow-fail', action='store_true', help='검증 실패 파일이 있어도 통과 파일만 반영')
    args = ap.parse_args()

    files = collect(args.files, args.dir)
    if not files:
        ap.error('검증할 JSON 파일이 없습니다.')

    good, bad = [], 0
    for fp in files:
        try:
            raw = json.load(open(fp, encoding='utf-8'))
        except Exception as e:
            print(f'FAIL {fp}: JSON 파싱 오류 — {e}')
            bad += 1
            continue
        # {"items": [...]} 또는 1명 객체만 허용
        raws = raw.get('items') if isinstance(raw, dict) and isinstance(raw.get('items'), list) else [raw]
        for r in raws:
            item, errs, warns = normalize_item(r)
            name = os.path.basename(fp)
            if errs:
                bad += 1
                print(f'FAIL {name}: ' + ' | '.join(errs[:6]))
                continue
            good.append((fp, item))
            print(f'OK   {name} — {summary(item)}')
            for w in warns[:6]:
                print('     ⚠ ' + w)

    print(f'\n검증 결과: 통과 {len(good)}건 · 실패 {bad}건')
    if bad and not args.allow_fail:
        sys.exit(1)
    if not good:
        sys.exit(1)

    items = [it for _, it in good]
    if args.sql:
        os.makedirs(os.path.dirname(os.path.abspath(args.sql)), exist_ok=True)
        header = ('-- OMP v5.6 음악사전 적재 SQL (import_artist_encyclopedia.py 생성)\n'
                  '-- artist_encyclopedia 테이블은 migrate_v56.sql / ensureSchema v56 이 만든다.\n\n')
        with open(args.sql, 'w', encoding='utf-8') as f:
            f.write(header + '\n\n'.join(to_sql(it) for it in items) + '\n')
        print('SQL 저장:', args.sql)
    if args.api:
        push_api(items, args.api, args.cookie_env)
    if args.d1:
        push_d1(items, args.token_env, args.account, args.db)
    if not (args.sql or args.api or args.d1):
        print('미리보기만 했습니다 (반영하려면 --sql / --api / --d1 중 하나를 지정하세요).')


if __name__ == '__main__':
    main()
