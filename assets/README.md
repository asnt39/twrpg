# PNG Sprite Override Guide (`assets/`)

이 폴더에 아래 파일명의 PNG 스프라이트를 넣으면 `src/assets.js`가 자동으로 감지해 코드 내 기본 16×16 픽셀 매트릭스 대신 이미지를 렌더링합니다.
파일이 없으면 오류 없이 자동으로 기본 픽셀 아트로 폴백합니다.

## 파일 매핑 테이블

| 키 | 파일 경로 | 권장 크기 | 용도 |
|---|---|---|---|
| `player` | `assets/player.png` | 16×16 | 용사 캐릭터 |
| `elder` | `assets/elder.png` | 16×16 | 촌장 NPC |
| `iron_sword` | `assets/iron_sword.png` | 16×16 | 철검 아이템/아이콘 |
| `pig` | `assets/pig.png` | 16×16 | 마을 돼지 (필드/아이템/투사체/모자) |
| `gate` | `assets/gate.png` | 32×32 | 남쪽 돌문 |
| `portal` | `assets/portal.png` | 32×16 | 2막 이동 포탈 |
| `tiles` | `assets/tiles.png` | 16×16 타일시트 (가로 10칸: 잔디, 돌길, 풀숲, 베어진 풀숲, 울타리, 긁힌 땅, 나무, 꽃, 물 1프레임, 물 2프레임) | 맵 타일 |
| `pedestal` | `assets/pedestal.png` | 16×16 | 철검 받침대 |
| `house` | `assets/house.png` | 64×48 | 마을 집 외관 |
| `farmer` | `assets/farmer.png` | 16×16 | 목장 주인 NPC |
| `kid` | `assets/kid.png` | 16×16 | 꼬마 민수 NPC |
| `chest` | `assets/chest.png` | 16×16 | 덤불 속 상자 (열림/닫힘 공용) |
| `well` | `assets/well.png` | 32×32 | 광장 우물 |

## 컬러 가이드 (Sweetie 16)
`#1a1c2c`, `#5d275d`, `#b13e53`, `#ef7d57`, `#ffcd75`, `#a7f070`, `#38b764`, `#257179`, `#29366f`, `#3b5dc9`, `#41a6f6`, `#73eff7`, `#f4f4f4`, `#94b0c2`, `#566c86`, `#333c57`
