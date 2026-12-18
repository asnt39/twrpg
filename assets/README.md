# Confirmed 1:1 Pixel-Art Sprite Sheets (`assets/`)

`src/assets.js`는 아래 4세트의 확정 도트 스프라이트 시트와 `meta.json`을 자동 로드하며,
모든 캔버스 렌더링에 `ctx.imageSmoothingEnabled = false` 및 CSS `image-rendering: pixelated`를 적용합니다.

## 시트 구성

1. **주인공 (맨발 5×4 걷기 시트)**
   - `assets/hero/twrpg_hero_eyes_fixed_160x128.png` (`160×128`, 셀 `32×32`)
   - 행: `0=정면(하)`, `1=좌`, `2=우`, `3=뒷면(상)`
   - 열: `0=대기`, `1=왼발`, `2=패싱(1px 바운스)`, `3=오른발`, `4=패싱` (이동 루프 `1→2→3→4`, 정지 `0`)

2. **NPC 7종**
   - `assets/npcs/twrpg_npcs_sheet_192x96.png` (`192×96`, 4×2, 셀 `48×48`) + `assets/npcs/meta.json`
   - ID: `chief`(촌장), `blacksmith`(대장장이), `guard`(마을 경비병), `villager`(목장 주인/마을 아줌마), `boy`(꼬마 민수), `skeleton_guard`(해골 경비병), `demonlord`(마왕 중갑)
   - bottom-center 바닥 정렬 (`y=47`), 32×32 주인공 비율에 맞춰 draw 스케일 보정 적용

3. **Act 1 상호작용/장비 오브젝트 9종**
   - `assets/objects/twrpg_act1_objects_sheet_360x40.png` (`360×40`, 9×1, 셀 `40×40`) + `assets/objects/meta.json`
   - 순서: `0=pig`, `1=sword`, `2=cauldron`, `3=signpost`, `4=bucket`, `5=anvil`, `6=dentures`, `7=beehive`, `8=haybale`

4. **Act 1 배경 타일 및 프롭 9종**
   - `assets/tiles/twrpg_act1_tiles_sheet_360x40.png` (`360×40`, 9×1, 셀 `40×40`) + `assets/tiles/meta.json`
   - 순서: `0=grass_plain`, `1=grass_flowers`, `2=dirt_path`, `3=tree`, `4=rock`, `5=fence`, `6=house`, `7=well`, `8=stone_gate`
