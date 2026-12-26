# Kone Helper

코네(kone.gg)를 편하게 보는 브라우저 확장 프로그램입니다. Base64로 적힌 문장을 자동으로 풀어 읽을 수 있는 글로 바꾸고, 사용자 차단과 메모를 지원합니다. 1.2.2까지의 이름은 "코네 Base64 디코더"였습니다.

![게시물 화면](store/images/screenshot-1-post.jpg)

> 코네(kone.gg)와 관계없는 비공식 도구입니다.

## 기능

- **풀어 주는 곳:** 게시물 제목과 본문, 게시물 댓글 내용(답글 포함), 글 목록(게시판, 검색 결과, 홈 화면 미리보기, 프로필의 게시글 목록). 댓글의 닉네임·시간·버튼·코네콘과 댓글 입력창, 프로필의 댓글 목록은 건드리지 않습니다.
- **주소는 카드로:** 풀린 결과가 `http://`나 `https://` 주소면 바로 열 수 있는 카드로 보여 주고, 복사·원문 보기 버튼을 붙입니다.
- **문장은 파란 표시로:** 누르면 Base64 원문을 보고 복사할 수 있습니다.
- **겹친 인코딩:** 두 번 이상 인코딩된 문장도 끝까지 풉니다.
- **오탐 방지:** 영어 단어, 작품 코드, 해시값, `HP=100` 같은 일반 글과 바이너리(이미지 등)는 그대로 둡니다.
- **여러 줄에 나뉜 Base64:** 본문 문단이나 댓글 줄마다 나뉘어 적힌 긴 Base64도 이어 붙여 한 덩어리로 풉니다. 줄마다 따로 풀리는 문장이면 줄마다 풉니다.
- **화면 전환 대응:** 글 이동, 페이지 넘김, 뒤로·앞으로 가기처럼 새로고침 없는 전환도 따라갑니다.
- **사용자 차단:** 닉네임(게시물 작성자, 댓글, 글 목록)을 우클릭해 "사용자 차단"(글 목록에서는 "닉네임 차단")을 누르면 그 사용자의 댓글과 글 목록(게시판·검색)의 글이 가려지고, 그 자리에 "차단한 사용자의 글", "차단한 사용자의 댓글"이라는 표시만 남습니다. 다른 사람이 단 답글은 남습니다. 해제는 팝업에서 합니다.
  - 팝업에서 "흔적 없이 숨기기"를 켜면 이 표시도 남기지 않고 글과 댓글을 화면에서 완전히 없앱니다.
  - 게시물이나 댓글에서 차단하면 댓글은 사용자 ID로, 글 목록은 차단할 때의 닉네임으로 찾습니다. 글 목록에서 차단하면 ID를 알 수 없어 댓글도 닉네임으로 찾습니다.
  - 닉네임 위에서 브라우저의 원래 우클릭 메뉴를 쓰려면 Shift를 누른 채 우클릭합니다.
  - 닉네임으로 찾는 곳에서는 상대가 닉네임을 바꾸면 다시 보이고 닉네임이 같은 다른 사람의 글도 가려집니다.
  - 작성자가 표시되지 않는 홈 화면 미리보기와 프로필의 목록은 가리지 않습니다.
- **사용자 메모:** 닉네임을 우클릭해 "메모"를 고르면 한 줄(100자까지) 적을 수 있고, 적은 메모는 게시물·댓글·글 목록의 닉네임 옆에 보입니다. 비우고 저장하거나 팝업에서 지울 수 있습니다.
  - 메모마다 색을 고를 수 있습니다. 견본 열 가지 중에서 고르거나 색상 코드(`ff6900`)를 적으며, 글자색은 잘 읽히는 쪽(검정·흰색)으로 정해집니다.
  - 사용자를 찾는 방식은 차단과 같습니다. 게시물·댓글에서 적으면 ID로, 글 목록에서 적으면 닉네임으로 저장합니다. 글 목록에서는 닉네임이 같은 다른 사람에게도 보입니다.
  - 차단과 메모는 같은 저장 공간을 나눠 씁니다. 합쳐서 약 500개까지이고, 긴 메모가 많으면 더 적어집니다.
- **라이트·다크 모드:** 코네의 화면 모드에 맞춰 보입니다.
- **팝업 설정:** 툴바의 확장 아이콘을 눌러 바꾸면 열린 코네 탭에 바로 적용됩니다.
  - 자동 디코딩 켜기·끄기
  - 디코딩 범위: 게시물 제목, 게시물 본문, 게시물 댓글, 글 목록을 따로 켜고 끄기
  - 짧은 Base64(16자 미만) 풀기
  - 풀린 주소가 kone.gg면 지금 탭에서 열기 (기본은 새 탭)
  - 강조 색상: 파랑, 초록, 보라, 주황, 분홍, 회색
  - 차단한 사용자 가리기 켜기·끄기, 흔적 없이 숨기기 (기본은 꺼짐), 차단 목록 보기와 해제 (자동 디코딩을 꺼도 동작)
  - 메모 보이기 켜기·끄기, 메모 목록 보기와 삭제 (자동 디코딩을 꺼도 동작)

## 설치

- **Chrome 웹 스토어:** [Kone Helper 설치하기](https://chromewebstore.google.com/detail/mokhlgnoagmdbodhondofohijipocooe)
- **소스에서 직접 설치(개발용):** 저장소를 내려받고 `chrome://extensions` → 개발자 모드 켜기 → "압축해제된 확장 프로그램을 로드합니다"에서 저장소 폴더를 고릅니다. 삼성 인터넷(PC)은 "압축 해제된 추가 기능 불러오기"로 같은 폴더를 고릅니다.

Chrome, Edge, 삼성 인터넷(PC) 등 Chromium 계열 브라우저에서 동작합니다(Manifest V3).

## 개인정보

어떤 정보도 수집하거나 외부로 보내지 않습니다. 모든 처리는 브라우저 안에서 이루어지고, 저장하는 것은 팝업 설정, 차단한 사용자 목록, 사용자 메모뿐입니다. 자세한 내용은 [개인정보처리방침](PRIVACY.md)을 보세요.

## 개발

- **브랜치:** git flow 방식. `main`은 배포본, `develop`은 개발 통합 브랜치입니다.
  - 기능은 `feature/*`, 버그 수정은 `fix/*`로 `develop`에서 만들어 `develop` 대상 PR을 엽니다.
  - 배포는 `release/<x.y.z>` → `main` PR, 긴급 수정은 `main`에서 `hotfix/<x.y.z>` → `main` PR입니다. `main`에 병합한 뒤에는 `main` → `develop` 역병합 PR을 엽니다.
  - `main`·`develop`에는 직접 push할 수 없고, PR에 승인 1개와 CI 검사 `test` 통과가 있어야 병합됩니다. 승인 뒤 새 커밋을 push하면 다시 승인받아야 합니다. 병합은 병합 커밋(merge commit)으로 합니다.
- **CI:** PR마다 GitHub Actions(`.github/workflows/ci.yml`)가 단위 테스트, E2E 스모크, 패키징을 실행합니다. 작업 이름 `test`는 필수 검사 이름이라 바꾸지 않습니다.
  - **워크플로 자체 검사:** `tests/workflows.test.js`가 워크플로 세 개의 규칙을 확인합니다(`actions/*`를 SHA로 고정, 최소 권한, 금지 트리거·secret 없음, `run` 안에 `${{ }}` 없음). YAML과 bash 문법도 보고, release·store 스크립트를 가짜 `gh`·`curl`로 돌려 봅니다. 로컬에 `jq`나 python3 yaml이 없으면 그 부분은 건너뛰고, CI는 건너뛰지 않습니다(`REQUIRE_WORKFLOW_CHECKS=1`).
  - **버전 검사:** `main` 대상 PR에서는 `scripts/check-version.js`가 아래를 확인합니다. 지워진 불변 릴리스처럼 태그 없이 막힌 버전은 스크립트의 `RETIRED`에 적어 둡니다.
    - SemVer 형식인지
    - `manifest.json`, `package.json`, `package-lock.json`의 버전이 같은지
    - 아직 쓰지 않은 태그이고, 최신 태그보다 높은지
    - 브랜치 이름(`release/<버전>`)과 버전이 같은지
    - `RELEASE_NOTES.md`의 첫 줄이 `# <버전>`이고 노트 내용이 있는지
  - Playwright 브라우저 설치는 러너 apt 저장소의 일시 오류에 대비해 3번까지 다시 시도합니다.
- **배포:** `main`에 반영되면 Actions(`.github/workflows/release.yml`)가 테스트 뒤 zip을 만들어 그 실행의 artifact `kone-base64-decoder-<버전>`(90일 보관)으로 올리고, GitHub Release 초안 `v<버전>`을 만듭니다. 초안의 노트는 `RELEASE_NOTES.md`에서 첫 줄을 뺀 내용이고, 그 아래에 커밋과 스토어용 zip 줄이 붙습니다.
  Release에는 zip을 붙이지 않습니다(불변 릴리스라 게시 뒤 첨부 파일을 뺄 수 없음). 초안을 게시할 때 태그가 생깁니다.
- **스토어 자동 배포:** Release를 게시하면 Actions(`.github/workflows/store.yml`)가 그 태그로 다시 빌드·테스트한 zip을 Chrome 웹 스토어에 올리고 심사에 제출합니다. 승인되면 스토어가 자동으로 공개합니다.
  - 인증은 GitHub OIDC → Google Workload Identity Federation → 서비스 계정 가장으로 합니다. 저장소 secret이나 서비스 계정 키는 쓰지 않습니다.
  - Google 쪽 provider는 이 저장소(repository_id `1473202849`)의 `release` 이벤트에서 도는 `store.yml@refs/tags/v*` 실행만 받습니다. 태그는 저장소 소유자만 만들 수 있으므로 Release 게시가 곧 배포 승인입니다.
  - 같은 버전은 스토어에 다시 올릴 수 없으니, 게시 전에 `manifest.json`·`package.json` 버전을 올렸는지 확인합니다.
  - 처음 한 번 하는 Google Cloud·개발자 대시보드 설정은 [docs/store-cd-setup.md](docs/store-cd-setup.md)에 있습니다.
- **테스트:** Node.js 20 이상에서 `npm test` (`node --test`).
  - **E2E 스모크:** `npm run test:e2e` (Playwright). 저장소를 확장으로 로드한 헤드 모드 Chromium에서 팝업과 게시물·댓글 디코딩을 확인합니다. 외부 사이트에는 접속하지 않습니다. 브라우저는 `npx playwright install chromium`, 화면이 없는 Linux에서는 `xvfb-run -a npm run test:e2e`.
- **화면 확인:** 저장소 폴더에서 `python -m http.server 5173`을 실행하고 `http://localhost:5173/tests/fixtures/` 아래 페이지를 엽니다. 확장 없이 코네 구조를 본뜬 페이지에서 콘텐츠 스크립트를 돌려 볼 수 있습니다(가짜 chrome API 사용).
  - `kone-post.html`: 게시물
  - `kone-list.html`: 글 목록
  - `stress.html`: 부하 테스트(3000문단과 계속 바뀌는 시계)
  - `popup.html`: 실제 팝업을 흉내 페이지에 연결
- **버전:** [SemVer](https://semver.org/lang/ko/) `주.부.수`를 따릅니다. 버그 수정과 놓친 Base64를 풀도록 감지 규칙을 고친 것은 수(`1.2.0` → `1.2.1`), 기능 추가·새 영역이나 새 형식 감지는 부(`1.1.0` → `1.2.0`), 크게 바뀌면 주(`2.0.0`)를 올립니다. 앞자리를 올리면 뒷자리는 0으로 돌립니다.
  - 한 번 게시한 버전 번호는 다시 쓰지 않습니다. 불변 릴리스라 태그 이름을 재사용할 수 없고(1.0.2가 이렇게 막혔습니다), 스토어도 같은 버전을 받지 않습니다.
  - 버전은 `release/<x.y.z>` 브랜치에서 `manifest.json`, `package.json`, `package-lock.json`을 함께 올립니다.
  - 같은 브랜치에서 `RELEASE_NOTES.md`를 이번 버전의 노트로 바꿉니다(첫 줄 `# <x.y.z>`, 사용자에게 보이는 변경만). 릴리스 PR 승인 때 노트도 함께 검토합니다.
- **패키징:** `npm run pack` → `dist/kone-base64-decoder-<버전>.zip`. manifest.json, icons/, src/만 넣습니다. 버전은 manifest.json과 package.json을 함께 올립니다.
- **구조:** 코네 화면 구조에 의존하는 선택자는 `src/content/selectors.js` 한 곳에 모았습니다. 감지·디코딩 로직은 `src/lib/base64.js`에 있고 DOM에 의존하지 않습니다.
- **스토어 자료:** 등록 문구와 개인정보 답변은 `store/listing.md`에 있습니다. 스크린샷과 홍보 타일은 `node scripts/store-shots.js`로 `store/images/`에 다시 만듭니다. 헤드리스 Chrome·Edge를 쓰고, 브라우저를 못 찾으면 `BROWSER` 환경 변수로 경로를 지정합니다. 글꼴은 [Pretendard](https://github.com/orioncactus/pretendard)를 먼저 쓰고, 설치돼 있지 않으면 맑은 고딕을 씁니다.
- **아이콘:** `scripts/icons.html`을 브라우저로 열어 다시 그릴 수 있습니다(결과는 `icons/`).
- **팝업 폰트:** Pretendard JP에서 팝업에 쓰는 글자만 남긴 가변 폰트 `src/popup/fonts/popup-sans.woff2`(약 66KB)입니다.
  - OFL에 따라 수정본 이름은 "Popup Sans"입니다.
  - 팝업 문구를 바꾸면 `python scripts/subset-font.py <PretendardJPVariable.woff2>`로 다시 만듭니다(fonttools, brotli 필요).

## 라이선스

[MIT](LICENSE). 팝업 폰트(Pretendard JP 기반)는 [SIL Open Font License 1.1](src/popup/fonts/OFL.txt)을 따릅니다.
