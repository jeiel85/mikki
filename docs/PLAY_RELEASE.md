# Play 출시

채널은 Google Play 하나입니다. GitHub에는 소스와 웹판만 있고 APK를 내지 않아 flavor를 나누지 않았습니다. GitHub 등 다른 채널에도 앱을 내보내게 되면 그때 flavor와 키를 나눕니다.

1. `npm run android` → `JAVA_HOME`을 Android Studio의 `jbr`(JDK 21)로 두고 `android/gradlew bundleRelease`
   업로드 키는 `.keystore/`에 있고 git에서 빠집니다. 백업: `G:\내 드라이브\모바일 앱 개발\미끼\릴리즈 키스토어\`
   인증서 SHA-256 `05:A6:53:A2:92:3E:B4:10:64:9B:11:3C:A3:72:67:10:6A:A3:6F:AC:CB:ED:F7:4E:EB:A8:D2:CA:3B:95:87:75`
2. `play-publish` 스킬로 비공개 테스트(`alpha`)에 업로드. 첫 버전만 `-Status draft`로 올리고 콘솔의 게시 개요에서 제출합니다.
3. 버전은 `android/app/build.gradle`의 `versionCode`·`versionName`

## 콘솔에 넣는 값

| 항목 | 값 |
|---|---|
| 앱 이름 / 기본 언어 | 미끼 / 한국어(ko-KR) |
| 패키지 | `com.jeiel85.mikki` |
| 유형 / 카테고리 / 가격 | 게임 / 아케이드 / 무료 |
| 스토어 글 | `store/listing/ko-KR.md`, 출시 노트 `notes-ko.txt`·`notes-en.txt` |
| 그림 | 아이콘 `public/icon/icon-512.png`, 그래픽 `art/store/feature-1024x500.png`, 화면 `store/screenshots/` |
| 개인정보처리방침 | `https://jeiel85.github.io/mikki/privacy.html` (원본 `store/privacy.html`, 앱의 설정에서도 열림) |
| 광고 | 있음 (보상형만) |
| 광고 ID | 사용함: 광고, 분석, 부정 행위 방지 |
| 앱 액세스 권한 | 모든 기능을 제한 없이 이용 가능 |
| 데이터 보안 | Google 광고 SDK가 수집·공유: 대략적인 위치(IP), 앱 상호작용, 비정상 종료 로그·진단, 기기 또는 기타 ID. 목적은 광고, 분석, 부정 행위 방지. 전송 중 암호화. 게임이 스스로 보내는 정보는 없음 |
| 타겟층 | 18세 이상(아동 대상 아님) |
| 비공개 테스트 | 대한민국, `sitdory-tester@googlegroups.com` |
| AI 애셋 표시 | 아이콘과 그래픽은 표시, 게임 화면은 표시하지 않음 |

광고는 Google의 시험용 ID라 수익이 없습니다. 상품 3개는 아직 등록하지 않아 앱에 상점이 나타나지 않습니다([수익 구조](MONETIZATION.md)). 유럽 경제 지역·영국·스위스는 실제 광고 ID로 바꾸고 동의 양식을 확인하기 전에는 넣지 않습니다.

## 출시 기록

| 날짜 | 버전 | 트랙 | 결과 |
|---|---|---|---|
| 2026-12-28 | 2.0.0 (1) | — | **앱을 만들지 못함**: 콘솔이 "새 앱 생성의 주간 한도에 도달했습니다. 다음 주에 다시 시도해 주세요."로 막음. 이름·패키지·신고 내용·비공개 테스트 제출은 사용자가 승인함. 서명한 AAB(인증서 일치)와 스토어 글·화면은 준비됨. 2027-01-04 오전에 앱 만들기부터 이어서 진행하도록 예약함 |
