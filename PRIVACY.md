# 개인정보처리방침 (Privacy Policy)

시행일: 2026-12-26

## 한국어

"Kone Helper"(이하 확장 프로그램)는 사용자의 개인정보를 수집하지 않습니다.

- **수집하는 정보:** 없습니다. 방문 기록, 페이지 내용, 개인 식별 정보 등 어떤 정보도 개발자가 수집하지 않습니다.
- **처리 방식:** Base64 문장의 디코딩과 차단한 사용자의 글 숨기기, 메모 보이기는 모두 사용자의 브라우저 안에서만 이루어집니다. 아래의 "링크 만료 표시"를 켜지 않으면 외부 서버로 어떤 데이터도 보내지 않습니다.
- **링크 만료 표시(선택, 기본 꺼짐):** 이 기능을 켜면 화면에 보이는 다운로드 링크가 남아 있는지 확인하려고 그 링크의 사이트(kio.ac, MEGA, Pixeldrain, MediaFire, Google Drive)에 브라우저가 직접 접속합니다.
  - 이때 링크의 파일 ID가 전달되고, 보통의 웹 접속처럼 IP 주소와 브라우저 정보도 그 사이트에 보입니다. 쿠키와 보고 있던 페이지 주소, MEGA 링크의 복호화 키는 보내지 않습니다.
  - 개발자의 서버는 거치지 않습니다. 확인 결과는 브라우저를 닫으면 지워지는 임시 저장소(`chrome.storage.session`)에만 둡니다.
- **동작 범위:** kone.gg 페이지에서만 동작합니다. 다른 사이트의 내용은 링크 만료 표시를 켰을 때 위 사이트들의 응답만 읽습니다. kio.ac는 사용자가 접근을 허용한 뒤에만 접속하며, 허용은 브라우저의 확장 프로그램 설정에서 언제든 취소할 수 있습니다.
- **저장하는 정보:** 팝업에서 고른 설정(자동 디코딩 켜기·끄기, 디코딩 범위, 짧은 Base64 풀기, 링크 여는 방식, 링크 만료 표시, 강조 색상, 차단한 사용자 가리기, 흔적 없이 숨기기, 메모 보이기), 직접 차단한 코네 사용자의 ID·닉네임·차단한 시각, 직접 적은 메모와 메모 색, 그 대상의 ID·닉네임·적은 시각만 브라우저의 확장 저장소(`chrome.storage.sync`)에 저장합니다. 이 값은 브라우저 동기화 설정에 따라 사용자의 Google 계정에 동기화될 수 있으며, 개발자는 이 값에 접근할 수 없습니다. 차단을 해제하거나 메모를 지우면 그 항목은 저장소에서 지워집니다.
- **제3자 제공:** 개발자가 수집하는 정보가 없으므로 제공하거나 판매하는 정보도 없습니다. 링크 만료 표시를 켰을 때 위 사이트들에 직접 접속하는 것이 유일한 외부 통신입니다.

이 방침이 바뀌면 이 문서를 고치고 시행일을 갱신합니다. 문의는 [GitHub 이슈](https://github.com/starark957/kone-helper/issues)로 남겨 주세요.

## English

"Kone Helper" (the extension) does not collect any personal data.

- **Data collected:** None. The developer does not collect browsing history, page content, or personally identifiable information.
- **Processing:** Decoding Base64, hiding posts from blocked users and showing your notes all happen locally in your browser. Unless you turn on "link status" below, no data is sent to any external server.
- **Link status (optional, off by default):** When you turn this on, your browser connects directly to the site of each download link visible on the page (kio.ac, MEGA, Pixeldrain, MediaFire, Google Drive) to check whether it still exists.
  - The site receives the file ID in the link and, as with any web request, your IP address and browser information. Cookies, the address of the page you are viewing and MEGA decryption keys are not sent.
  - Nothing passes through the developer's servers. Results are kept only in temporary storage (`chrome.storage.session`) that is cleared when the browser closes.
- **Scope:** The extension runs only on kone.gg pages. It reads content from other sites only when link status is on, and only the responses of the sites above. It connects to kio.ac only after you grant access, which you can revoke at any time in the browser's extension settings.
- **Stored data:** Only the options chosen in the popup (automatic decoding on/off, which areas to decode, short Base64, how links open, link status, highlight color, covering blocked users' posts and comments, removing them without a trace, showing notes), the ID, nickname and block time of the Kone users you chose to block, and the notes you write and their colors, with the ID, nickname and time of each are stored in the browser's extension storage (`chrome.storage.sync`). Depending on your browser sync settings it may be synced to your Google account; the developer has no access to it. Unblocking a user or deleting a note removes that entry from storage.
- **Sharing:** Since the developer collects no data, none is shared or sold. The direct connections to the sites above while link status is on are the only external communication.

If this policy changes, this document and its effective date will be updated. For questions, please open a [GitHub issue](https://github.com/starark957/kone-helper/issues).
