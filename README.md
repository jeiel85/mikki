# 미끼 (Mikki) — 먹이사슬을 거슬러 오르는 낚시 액션

잡은 물고기가 다음 미끼가 되는 낚시 액션 게임입니다. 전갱이로 시작해 먹이사슬을 거슬러 오르고, 지치기 전에 감아올리며, 올라오는 길에 물고기 떼를 삼킨 뒤 수면 위로 뛰어오르는 순간을 찍습니다. 한 판은 처음에 30~45초, 물때가 오르면 1분 30초쯤입니다.

![미끼](art/store/feature-1024x500.png)

**[브라우저에서 바로 하기](https://jeiel85.github.io/mikki/)** · [개인정보처리방침](https://jeiel85.github.io/mikki/privacy.html)

| 장르 | 기기 | 기술 | 상태 |
|---|---|---|---|
| 낚시 액션 | 웹, Android | TypeScript · three.js · Capacitor | 웹판 공개, 안드로이드는 Google Play 비공개 테스트 제출 |

- 웹판은 `main`에 합쳐지면 GitHub Pages로 배포됩니다. 안드로이드는 `android/`(Capacitor)에 있습니다.
- 처음에는 복셀 낚시 게임 "Crossy Fish"였습니다. 저장소 이름도 `crossy-fish`에서 `mikki`로 맞췄습니다.

## 조작

| | 손가락 | 마우스 | 키보드 |
|---|---|---|---|
| 미끼 움직이기 | 누른 채 끌기 | 커서 | 방향키 · WASD |
| 챔질 | 이빨이 맞물릴 때 떼기 | 누르기 | 스페이스 |

## 구조

순수 규칙과 화면을 나누고, `game.ts` 하나가 둘을 잇습니다. 규칙은 화면·소리·브라우저를 모르므로 Node에서 그대로 돌려 봇으로 재고 시험합니다. MVC로 보면 모델은 `sim`·`meta`, 뷰는 `view`·`ui`·`audio`, 컨트롤러는 `game.ts`입니다.

| 자리 | 책임 |
|---|---|
| `src/sim/` | 한 판의 규칙. 초당 120번 고정 간격으로 돌고, 일어난 일은 `events`로만 알립니다. 물고기 18종, 카드 14장, 장비 5종, 물때 15단계의 수치도 여기 있습니다. |
| `src/meta/` | 판과 판 사이. 저장(깨진 값은 항목별로 고쳐 읽음), 장비 구입, 도감, 일감, 통발, 보상 한도. |
| `src/view/` | three.js 렌더러. `stage.ts`가 규칙을 읽어 그리기만 합니다. 물·빛은 `medium.ts`의 셰이더를 모두가 함께 씁니다. |
| `src/ui/` | HTML 화면. `hud.ts`(판 위), `pages.ts`(메뉴), `kit.ts`(아이콘·로고·단추). |
| `src/audio/` | 효과음과 층으로 쌓이는 음악. |
| `src/platform/` | 안드로이드의 광고·결제·뒤로 가기. 웹에서는 광고·상점 단추가 나타나지 않습니다. |
| `src/game.ts` | 입력 → 규칙 → 화면·소리의 흐름, 시간(순간 멈춤·느린 화면), 메뉴 전환. |

## 만들기

Node 22.18 이상이 필요합니다.

```
npm ci
npm run dev        # http://localhost:3177
npm test           # 규칙·균형·저장 시험
npm run build      # dist/
npm run android    # 빌드해서 안드로이드 프로젝트에 넣기 → android/gradlew assembleDebug
```

안드로이드 빌드에는 JDK 21이 필요합니다(Capacitor 8). 출시용 빌드는 서명 정보가 없으면 멈춥니다.

### 재는 도구와 그림 도구

```
node tools/bots.ts                  # 실력별 봇의 한 판 (크기·수입·시간)
node tools/career.ts 80 okay        # 여러 판에 걸친 성장 속도
node tools/play.mjs out 412x892 ... # 실제 게임을 몰아 화면 찍기 (개발 서버 필요)
node tools/flows.mjs                 # 멈춤·광고가 창과 겹칠 때 게임이 얼지 않는지 (개발 서버 필요)
node tools/device.mjs <시리얼> out  # 안드로이드 기기에서 봇으로 한 판 돌려 프레임 재기 (npx vite build --mode probe 로 만든 앱)
python tools/art/fish_paint.py      # 물고기 피부
python tools/audio/make.py          # 효과음과 음악
python tools/font/subset.py         # 화면에 쓰는 글자만 남긴 글꼴 (문구를 바꾸면 다시 돌립니다)
```

물고기·바다·소리는 모두 이 저장소의 코드로 만들었습니다. 외부에서 가져온 것은 글꼴뿐입니다(Pretendard, Black Han Sans — SIL OFL 1.1, `public/font/LICENSE-*`).

## 문서

[결정 기록](docs/DECISIONS.md) · [수익 구조](docs/MONETIZATION.md) · [Play 출시](docs/PLAY_RELEASE.md) · [미술 기준](art/STYLE.md) · [남은 일](BACKLOG.md)

## 라이선스

모든 권리 보유(All rights reserved)입니다. 저장소는 개발 과정을 보여 주려고 공개한 것이며 오픈소스가 아닙니다. 자세한 내용은 [LICENSE](LICENSE)에 있습니다.
