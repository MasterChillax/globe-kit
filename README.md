# @masterchillax/globe-kit

기준 지구본(KINX MapLibre 지구본)을 **정책으로** 공유하는 순수 TypeScript 패키지. 렌더러 코드는 없다 — `maplibre-gl` 을 import 하지 않는다.
앱(KINX·Jarvis 웹 지구본, corea 모바일 스타일)은 여기서 나온 소스·레이어·표기·`dropped[]` 를 그대로 붙인다.
결정 기록: https://github.com/MasterChillax/kinx-monitor-dashboard/issues/66 (2026-09-17, A 접목판).

## 무엇을 보장하나

| 보장 | 어떻게 |
|---|---|
| 키 없는 소스는 배포되지 않는다 | `resolveStack()` 이 `keyRequired` 공급자를 키가 없으면 `dropped:[{id, reason:'missing-key'}]` 로 뺀다 |
| 라이선스 범위 밖 소스는 배포되지 않는다 | `license.usage/exposure/platforms` 와 앱 프로필(usage·exposure·platform)을 대조, 영리 동의(`consentId`)는 서면 기록이 있어야 통과 |
| 금지 호스트는 어디에도 못 들어간다 | `registry.denied`(무키 Esri·구 GIBS 호스트·EOX NC·Google Map Tiles) — 리졸버는 절대 방출하지 않고 `validateStyleMin()` 이 어떤 스타일에서든 잡는다. 스타일 URL 오버라이드도 금지 호스트면 throw. CARTO 는 v0.2.2 부터 **키 있는 백업 공급자**(`carto-dark-matter`, `CARTO_API_KEY`) — 키 없이 오버라이드하면 throw |
| 라벨은 어느 화면에서나 한국어 먼저 | 소유자 결정(2026-09-17): `labelTextField()` = `coalesce(name:ko, name:latin, name)`. `localizeLabels(style)` 로 스타일 객체 전체에, 라이브 맵엔 `setLayoutProperty(id, 'text-field', labelTextField())`. 바다 이름(동해)은 OFM dark 가 점 피처를 안 그리므로 `seaNameLayerFrom(water_name 레이어)` 로 Point 레이어를 하나 추가 |
| 표기(attribution)가 빠지지 않는다 | 레지스트리 항목마다 필수, 리졸버가 `attribution[]` 로 모으고 `buildNotices()` 가 THIRD_PARTY_NOTICES 를 생성 |
| 라벨이 영상 밑에 깔리지 않는다 | `firstSymbolLayerId()` / `insertUnderLabels()` — 벡터 스타일의 **첫** symbol 레이어 앞에 래스터를 끼운다 |
| 한국 제약 | native(폰) 프로필은 `projection/sky/terrain` 을 방출하지 않고 등고선·표고 레이어를 금지(별표1). V-World 는 표출 전용·`cacheable:false`·영리는 동의 필요 |
| 게이트가 실제로 실패할 수 있다 | `pnpm selftest` — 위반을 주입한 스타일이 빨강이어야 통과. "0건" 은 "안 돌았음" 과 구별돼야 한다 |

## 사용

루트 엔트리는 **브라우저 번들 안전**이다(v0.2.0 — node 내장 import 0, `pnpm browser-check` 로 고정). 클라이언트 컴포넌트에서 바로 import 해도 되고, 서버 라우트에서 계산해 JSON 으로 내려줘도 된다.

```ts
import { loadRegistry, resolveStack, keysFrom, firstSymbolLayerId, validateStyleMin, buildNotices } from '@masterchillax/globe-kit';

const registry = loadRegistry();            // 번들된 registry/providers.json (fs 없음)
const stack = resolveStack(registry, {
  app: 'jarvis', usage: 'personal', exposure: 'private', platform: 'web',
  // 키는 **명시 맵**으로. Next 는 `process.env.NEXT_PUBLIC_X` 정적 참조만 인라인하므로
  // `name => process.env['NEXT_PUBLIC_' + name]` 는 클라이언트 번들에서 항상 undefined 다.
  keys: keysFrom({ ARCGIS_API_KEY: process.env.NEXT_PUBLIC_ARCGIS_API_KEY, VWORLD_KEY: process.env.NEXT_PUBLIC_VWORLD_KEY }),
  consents: [],                              // 예: ['vworld-commercial'] (서면 있을 때만)
});
// map = new maplibregl.Map({ style: stack.styleUrl, ... })
// map.on('load', () => { for (const [id, s] of Object.entries(stack.sources)) map.addSource(id, s);
//   const anchor = firstSymbolLayerId(map.getStyle().layers); for (const l of stack.layers) map.addLayer(l, anchor ?? undefined);
//   if (stack.terrain) map.setTerrain(stack.terrain); });
// stack.dropped → 화면 진단 패널에 그대로 (왜 위성이 없는지 사용자가 본다)
```

- `std-overview`(GIBS Blue Marble, 소스 z≤8)는 레이어 `maxzoom: 9`, `std-night`(Black Marble, 소스 z≤8)는 `maxzoom: 10` 으로 나온다 — 그 줌부터 숨어 벡터 지도가 드러난다. 안 그러면 z15 에서 z8 픽셀 하나가 화면을 채워 지도가 반전된 것처럼 보인다(Jarvis 실측).
- 위성/야간 래스터가 **실제로 그려지는 동안**(`rasterDrawnAt(layer, map.getZoom())`)은 `fillsAboveAnchor(map.getStyle().layers, anchor)` 가 돌려주는 fill 레이어(OFM dark 의 `building`·aeroway — 첫 symbol 뒤에 오는 불투명 fill)를 `visibility: none` 으로 숨긴다. 안 숨기면 z12+ 도시에서 영상이 검은 블록에 덮인다. 도로선·라벨은 그대로 둔다(하이브리드).
- **표기**: `AttributionControl` 의 `customAttribution` 에는 `stack.customAttribution`(+ 앱 고유 크레딧)만 넘긴다 — 현 레지스트리에선 빈 배열이다. 래스터 크레딧은 소스 spec 에 실려 MapLibre 가 **켜진 소스만** 표기하고, OpenFreeMap 은 자기 TileJSON 이 표기한다(`attributionInStyle`). `stack.attribution` 전체를 join 하면 OFM 이 두 번, 꺼진 야간·지형 크레딧이 항상 붙는다. `stack.attribution` 은 THIRD_PARTY_NOTICES(`buildNotices`) 용이다.
- `validateStyleMin` 의 attribution·tileSize 규칙은 **레이어가 실제로 그리는 소스**에만 건다(OFM dark 에는 참조 없는 래스터 소스 `ne2_shaded` 가 있다). 금지 호스트·키 리터럴 규칙은 참조 여부와 무관하게 전 소스에 건다.
- **백업 스타일**: `stack.styleFallbacks`(현재 `carto-dark-matter`, 키 있을 때만) — 기본 `styleUrl` 은 항상 OpenFreeMap. 앱이 스위치(`NEXT_PUBLIC_BASEMAP_STYLE_URL` 등)로 넘길 땐 `resolveBasemapStyleUrl(registry, override, profile.keys)` 가 키 없는 CARTO 를 거부하고, 키는 요청마다 앱이 붙이며(`keyPlacement: 'request'`), 그 공급자의 `attribution` 을 앱이 직접 표기한다(`customAttribution` 엔 안 들어 있다).
- **라벨식은 "한국어 먼저"의 완전한 뜻**(v0.2.6, Corea 실측): `labelTextField()` = `name:ko` → **한글 `name`** → `name:latin` → `name`. name:ko 없는 한국 지물(서울 z14 길 5/391·장소 1/203·물 이름 2/11)이 로마자("Yulgok-ro 5-gil")로 나오던 것을 막는다. MapLibre style-spec 으로 유효성·평가를 테스트에서 고정.
- **스타일 URL 스위치 게이트**(v0.2.6): https 만, URL 정규화(소문자 호스트·기본 포트 제거), 키 있는 공급자는 **서브도메인까지** 판정(`tiles.basemaps.cartocdn.com` 도 CARTO → 키 없으면 throw), `{ exposure: 'public' }` 이면 레지스트리에 없는 호스트 거부(처리방침이 수신자를 명시해야 하므로). private 앱은 자체 호스팅 허용(`sourceNotices()` 가 `unregistered-host` 로 알림).
- **라벨 치환 범위**(v0.2.5, Corea 실측): `localizeLabels` 는 `readsName(text-field)` 인 층만 바꾼다 — `name`·`name:*`·`name_*` 를 읽는 층. OFM dark 의 `highway_name_motorway`(`["to-string",["get","ref"]]`, 고속도로 번호)·화살표·고정 문자열은 그대로.
- **바다 이름 paint**(v0.2.5): `seaNameLayerFrom` 은 템플릿 paint 를 물려받지 않는다 — OFM dark 의 `water_name` 은 검정 0.7·halo 0 이라 물 면 위에서 1.16:1(그려지지만 안 보임). 기본은 `SEA_NAME_PAINT_DARK`(#a8b9ac, halo 1 — 물 위 약 8.4:1), `opts.paint` 로 덮어쓴다. 스크린샷으로 확인할 것 — `queryRenderedFeatures` 는 대비를 모른다.
- **등록 호스트는 서브도메인 포함**(v0.2.5): CARTO 스타일의 소스(`tiles.basemaps.cartocdn.com`)는 `basemaps.cartocdn.com` 등록으로 통과(라벨 경계만, 접미 유사 호스트 `…cartocdn.com.example.net` 은 여전히 `unregistered-host`).
- **`stack.dropped`**(v0.2.3): 프로필이 못 싣는 공급자만, `{ id, reason, kind, role }`. 백업 스타일(`fallback: true`)은 키가 없어도 여기 안 들어온다 — 진단 줄에 "백업: 키 없음"을 띄울 이유가 없어서. 앱은 `role`(satellite·korea-satellite·…)로 문구를 고른다.
- **동해 픽스처**: `registry.korea.labelFixtures` 의 동해는 (134.0, 39.5) z5 `water_name` 소스 피처(`name:ko`) 기준이다 — `querySourceFeatures` 로 데이터를, `seaNameLayerFrom` 을 붙인 뒤 `queryRenderedFeatures` 로 표시를 검증한다. 독도는 z9 "독도리"(village).
- 스크립트·테스트에서 다른 레지스트리 파일을 읽으려면 `import { loadRegistryFile } from '@masterchillax/globe-kit/node'`(node 전용). 레지스트리 JSON 자체는 `@masterchillax/globe-kit/registry` 로도 import 된다.
- 정적 린트는 **자리표시자 키**로 만든 스택에 건다: `keysFrom({ ARCGIS_API_KEY: '{ARCGIS_API_KEY}', … })`. 실제 키가 든 런타임 URL 은 `key-literal` 에 걸리는 게 맞다(키가 스타일 픽스처에 박히는 걸 막는 규칙).

CI 게이트(앱 쪽): 앱의 실제 프로필로 `resolveStack` 결과 스냅샷을 픽스처와 대조하고, 최종 스타일에 `validateStyleMin(style, registry, { platform, app, today })` 이 0건인지, 그리고 위반을 주입한 사본이 **빨강**인지 둘 다 검사한다.

## 층의 그림 (v0.8.0)

`src/icons.ts`. 한 표시가 네 가지를 말하고 서로 섞이지 않는다.

| 보이는 것 | 뜻 | 어디에 |
|---|---|---|
| 그림의 모양 | 무엇인가 | `ICONS` |
| 색 | 갈래: 전력, 가스·석유, 산업, 항만·바다, 통신·데이터, 그 밖 | `FAMILIES` |
| 채움 | 단계: 채움, 반 채움, 테두리, 회색 테두리 | `stage` |
| 바깥 고리 | 보는 회사와의 관계 | `relation.ts` |

- 같은 그림을 이어받은 하위 층은 모서리의 작은 표시(`BADGES`)로 가른다.
- 선은 생김새와 색이 함께 다르다(`ROUTES`). 점선은 단계의 말로 남겨 둔다. 지도에서는 선 위에 `buildPaint()`의 층을 `BUILD_ZOOM`부터 얹는다.
- 목록과 범례는 `iconSvg()`/`routeSvg()`를 `ICON_VIEW`에, 지도는 `iconImage()`를 `iconImageId()`로 넣는다. 둘은 `iconParts()` 하나를 그린다.
- 그림은 모두 이 저장소에서 새로 그렸다. 남의 아이콘은 없다.
- `KINDS`의 표시는 앱이 옮겨 갈 때까지 남아 있다.

## 바탕 한 벌 (v0.3.0)

앱마다 따로 정하던 "어느 줌에서 무엇을 그리나"를 `createBasemap` 하나가 정한다. 처음 여는 스타일과 켜 둔 지도의 전환이 같은 규칙에서 나온다.

```ts
const base = readableNames(localizeLabels(fetchedStyle));   // 한국어 먼저, 흰 이름(앱이 자기 색을 입혀도 된다)
const basemap = createBasemap(base, stack);
new maplibregl.Map({ style: basemap.style({ view: 'auto' }), ... });
applyBasemap(map, basemap.states({ view: 'satellite' }));   // 전환
droppedNotes(stack);                                 // ['위성 사진: 키 없음'] → 화면에 그대로
```

| 보기 | 그리는 것 |
|---|---|
| `dark` | 벡터 지도, 지형 음영, z14부터 3D 건물 |
| `satellite` | Esri 사진(키 없으면 z9까지 Blue Marble) |
| `auto` | 어느 거리에서나 Esri 사진(v0.7.5. 그전에는 멀리서 `dark`, z10.6부터 사진). 사진이 오기 전과 오지 않을 때는 `dark`. 멀리서 어두운 지도를 쓰려는 앱은 `autoFade: [10.6, 11.2]`처럼 고르고(v0.5.1), 그때는 멀리서 사진 타일을 요청하지 않는다. 길, 음영, 이름 색이 모두 이 값을 따른다 |
| `night` | z10까지 Black Marble, 그다음은 벡터 지도 |

- **키의 답을 기다리지 않는다**(v0.7.4): 지도를 먼저 만들고 `askPhotoKey(key)`의 답은 나중에 받는다. 답은 몇 초 걸릴 수 있다. 그동안 사진을 바로 깔지, `photoStopped: true`로 어두운 지도를 보이다가 `accepted`에서 바꿀지는 앱이 고른다. `refused`가 오면 `photoStopped: true`로 두고 `PHOTO_REFUSED_NOTE`를 보인다. 타일 창구(`ibasemaps-api`)는 키처럼 생긴 글자면 틀리거나 만료된 것에도 사진을 준다. 만료와 허용 주소는 그 앞의 스타일 창구(`basemapstyles-api`)가 가린다(2026-12-24 실측). 타일이 온다고 키가 정상인 것이 아니다. 타일 주소 자체는 Esri 문서가 스타일의 바탕 서비스로 적은 것이다(https://developers.arcgis.com/rest/basemap-styles/service-data/).
- **보는 도중에 멈추면**: `watchPhotos(map, () => ...)`가 한 번 알린다. `photoStopped: true`로 바꾸고 `PHOTO_STOPPED_NOTE`를 보인다. 키가 없을 때와 같은 지도가 된다.
- **앱별 하루 사용량**: 앱마다 키가 따로면 Esri가 세어 준다. location.arcgis.com 로그인 → Usage → Developer credentials → 키 선택. 날짜별 장수와 CSV가 나온다. 무료 한도는 계정 하나의 합계다.
- **키는 로그인 뒤에만**: Next의 `/_next/static` 조각은 앱 안의 로그인 검사(proxy matcher)에서 빠지는 일이 많다. 앞단에서 막지 않는 앱은 키를 번들에 넣지 말고 로그인 뒤 API로 내려준다.
- **사진 톤** `tone`: `full`(기본, 받은 그대로. v0.7.2부터) / `muted`(밝기 62%, 채도 -0.3). 값은 `PHOTO_TONES`, 기본은 `DEFAULT_TONE` 한 곳이다. **원본 밝기의 밝은 모래와 구름 위에서는 테두리 없는 흰 글자가 묻힌다.** 이름과 점에 어두운 테두리를 두른다. `readableNames`의 이름은 테두리가 없으니, 그것만 쓰는 앱은 화면을 보고 테두리를 더하거나 `muted`를 준다.
- **이음매**: Esri는 z10까지와 z11부터가 다른 사진이다. 소스를 나눠 서로의 타일로 빈자리를 채우지 않는다.
- **앱의 이름과 선**: `basemap.overPhoto(choice, { map: 색, photo: 색 })`가 사진이 있는 줌에서만 다른 값을 주는 식을 준다.
- **바다의 음영(v0.3.2)**: 높이 자료에는 바다 밑도 있어 음영을 그리면 바다가 육지처럼 보인다. 지도의 물 면(`std-relief-water-*`)을 음영 위에 한 번 더 그려 해안선에서 끝낸다. 높이 0으로 자르지 않으므로 사해나 네덜란드처럼 바다보다 낮은 육지의 음영은 남는다. 호수와 강도 평평해진다. 물색은 `createBasemap`에 넘기기 전에 정한다. 열린 지도에서 바꾸면 이 층도 함께 바꾼다.
- **사진 위의 벡터**: 불투명한 면, 지형 음영, 3D 건물은 사진이 있는 줌에서 빠지고 도로는 옅어진다. 도로의 테두리(casing) 층은 사진 위에서 그리지 않는다(v0.7.3). 테두리와 속이 겹치면 큰길이 다시 검은 띠가 된다.
- **한국 사진(V-World)은 저절로 섞지 않는다.** 산업 시설 일부가 흐리게 가려져 있고, 바다에는 줌 8~12에서 네모난 얼룩이 있다(2026-12-24, 부산과 울산). 보려는 사람이 「한국 상세」 보기를 고른다. 위성이나 자동에 섞는 `korea: true`는 기본이 꺼짐이고, 쓰던 앱이 옮겨 간 뒤 없앤다. V-World 약관은 내용 변경을 금지하므로 톤을 걸지 않는다.
- **최근 위성** `stack.recent`: 날짜가 있어야 소스가 된다. `newestPicture(후보, 위치, 오늘, ports)`가 그 자리에서 구름이 적은 가장 최근 날을 찾고(모두 흐리면 가장 맑은 날을 「구름 많음」으로), `recentCaption(pick, 지도 줌)`을 화면에 보인다(그림이 없는 줌에서는 날짜 대신 어디서 보이는지 말한다). 30 m급은 줌 11–14에서만 그린다. 더 멀리서는 그날 위성이 지나지 않은 빈 타일이 바둑판처럼 보인다. 브라우저의 `ports`는 `browserPorts()`. 켜 둔 동안 `states({ view, recent })`에 넣어야 도로와 면이 비켜 준다.
- `pnpm live-check`: 실제 스타일과 실제 NASA 응답으로 확인(네트워크, 키 없음, CI 밖).

## 레지스트리 `registry/providers.json`

공급자 7에 날마다 영상 3(`gibs-viirs-daily`·`gibs-hls-s30`·`gibs-hls-l30`): `openfreemap-dark`(벡터 기본) · `gibs-bluemarble`(z≤8 오버뷰) · `gibs-black-marble`(야간) · `arcgis-world-imagery`(키) · `vworld-satellite`/`vworld-hybrid`(한국, 키+동의) · `terrarium-dem`(웹 지형). 각 항목은 라이선스 원문 URL·검증일·usage/exposure/platforms·캐시 가능 여부·키 이름을 갖는다.
`denied[]` 는 금지 호스트다. 앱별 예외(`Waiver`)는 끝나는 날을 가진 것과 결정을 근거로 하는 것 둘이고, **앱의 저장소에 적는다**. 이 저장소는 공개라서 어느 앱이 무엇을 예외로 쓰는지 여기 적지 않는다.

끝나는 날은 앱의 CI가 보고 **알리기만 한다**. 30일 전부터 알리고, 지난 뒤에도 배포를 막거나 자료를 빼지 않는다. 예외가 있는 앱은 `withWaivers`로 자기 것을 합쳐 시험한다(앱 이름과 자료는 지어낸 것):

```ts
test('지도 자료의 한시 허용을 알린다', () => {
  const own: Waiver[] = [
    { app: 'app-a', host: 'tiles.example.test', reason: '이용권 신청 중', issue: 'app-a#1', expires: '2027-03-31' },
    { app: 'app-a', host: 'data.example.test', reason: '까닭', issue: 'app-a#2', decision: { date: '2027-01-05', record: 'app-a/data' } },
  ];
  const { ended, ending } = waiverNotices(withWaivers(loadRegistry(), own), 'app-a', new Date().toISOString().slice(0, 10));
  for (const line of [...ended, ...ending]) console.warn(line);
});
```

오늘 날짜를 고정하지 않는다. 고정하면 끝난 것을 아무도 모른다. 등록되지 않은 자료는 `sourceNotices(style, registry, { app, today })` 가 알린다(v0.3.4부터 `validateStyleMin` 은 이 둘로 실패하지 않는다). **알지 못하는 것**: 자료를 내려받아 앱의 파일로 넣으면 주소가 없어 이 검사로는 모른다.

## 색, 기호, 깜빡임, 범례 (v0.4.0)
같은 것은 어느 지도에서나 같은 색과 같은 모양이다. 색은 무엇인지, 채움과 점선은 어디까지 왔는지를 말한다. 초록은 앱의 주인공만 쓴다. 앱에 색 값을 직접 적지 않는다.

```ts
import { ALERT, alertImage, groupRadius, legendRows, linePaint, LINE_EDGE, markImage, markImageId, MARK_PIXEL_RATIO, POWER_FUEL, startPulse } from '@masterchillax/globe-kit';

map.addImage(markImageId('gas', 'building'), markImage('gas', 'building'), { pixelRatio: MARK_PIXEL_RATIO });
map.addImage(markImageId('power', 'running', 'solar'), markImage('power', 'running', POWER_FUEL.solar.color), { pixelRatio: MARK_PIXEL_RATIO }); // 둘째 층
const { edge, line } = linePaint('gasPipe', 'planned', { edge: LINE_EDGE.photo }); // 테두리 층을 모든 선 아래에, 사진 위에서는 두껍게
const pulse = startPulse(map, matchMedia('(prefers-reduced-motion: reduce)').matches);
pulse.show([{ lon: 129, lat: 35 }, { lon: 127, lat: 37, from: groupRadius(12) + 1.5 }, { lon: 50, lat: 27, color: ALERT.color }]); // 줌이 바뀌면 다시
legendRows(['gas', 'own']); // 언제나 표의 차례로: 주인공, 가스
```

- **그림 이름은 `markImageId`로 짓는다.** 바탕 스타일도 그림을 갖고 있다. OpenFreeMap에는 `industry`가 있어서, 그냥 종류 이름으로 넣으면 공장 그림이 대신 나온다.
- **둘째 층**(`POWER_FUEL`, `VOLTAGE`, `CABLE_HOME`, `SUPPLIER_COLORS`, `SEA_MARKS`)은 한 종류 안의 구별이다. 모양은 그대로 두고 색만 바꾼다.
- **고른 것**은 흰 고리(`PICKED_RING`)다. 파랑은 가스와 가깝다.
- **깜빡임은 느긋하다**: 한 점에서 물결 하나가 2.5초(`PULSE_MS`)에 걸쳐 퍼지며 사라지고, 점마다 시작이 다르다. 한 번에 40개(`MOST_WAVES`)를 넘지 않는다. 수가 든 원의 층 이름을 `startPulse(map, isStill, { under: '원 층' })`로 주면 그 아래에 그려서, 이웃한 곳의 물결이 수를 지나가지 않는다. 더 많으면 가까운 것끼리 물결 하나를 함께 쓴다. 그래도 멀리서는 앱이 점을 묶음 원(`groupImage`)으로 묶어 넘기는 것이 낫다.
- **붉은 물결은 끊김과 경보에만 쓴다**(`ALERT`, 느낌표가 든 `alertImage()`). 범례에 `alertRow()`를 넣는다. `STATUS_COLORS.bad`는 색각 이상에서 케이블과 거의 같아 지도에 쓰지 않는다.
- **`STATUS_COLORS.good`은 주인공과 거의 같은 초록이다.** 화살표, 부호, 글자 없이 색만으로 쓰지 않는다.
- **앱의 도표 색도 같은 자로 잰다**: `expect(closeColours({ 매출: '#…', 영업이익: '#…' })).toEqual([])`. 기준은 보통 눈 15, 색각 이상 셋에서 8이다.
- 색은 골라잡은 것이 아니라 셈한 것이다. 값을 바꾸면 `tests/look.test.ts`가 가까워진 짝을 말해 준다.

## 고리: 한 곳이 우리에게 무엇인가 (v0.7.0)
가운데 기호는 그곳이 무엇인지, 둘레의 고리는 우리와 어떤 사이인지를 말한다. 앱은 사이만 넘기고(`PlaceRelation`), 그림은 모두 여기서 나온다. 고리의 이름과 설명 글은 앱이 정한다.

```ts
addRelationImages(map);                                     // 한 번. 바탕을 바꾼 뒤에도 다시 부른다
const look = placeLook({ own: 'live', others: ['coming'], isLikely: true }); // 피처의 properties로 넣는다
const { ground, rings, far } = relationLayers('places');    // ground → 앱의 기호 → rings 차례로 쌓는다. far는 줌 4.5보다 멀 때
const groups = groupPlaces(ownPlaces, scale, { orders });   // 멀리서: 36px 안의 우리 자리를 원반 하나로. 도는 곳과 기록만 있는 곳은 합치지 않고 옆으로 벌린다(v0.7.2부터). 원반은 돌려준 lat·lon에 그린다
groupLayers('groups');  pickedLayer('picked');              // groups의 properties는 groupLook(group). group.more.orders는 far에서 뺀다
const moved = spreadRings(ringed, scale);                   // 가까이서 24px 안에 겹친 고리를 34px로 벌린다(여섯 개까지)
const pulse = startPulse(map, isStill, { under: ground.id, onSlow: () => {} });
pulse.show(liveSpots(places));                              // 물결은 가장 바깥 고리의 밖에서 떠난다
ringRows({ own: '…', coming: '…' });                       // 범례. 낱말은 앱의 것
```

| `Ring` | 뜻 | 모습 |
|---|---|---|
| `own` / `record` | 우리 자리: 지금 있다고 확인됨 / 기록만 있음 | 초록 굵은 고리와 물결 / 초록 가는 고리. 멀리서는 속이 찬 원반 / 빈 원반과 수 |
| `tender` | 지금 열려 있음 | 노랑 실선 |
| `pending` | 닫혔고 결과를 모름 | 노랑 점 |
| `coming` | 앞으로 생김 | 흰빛 점선 |
| `rival` | 다른 회사 | 자홍 가는 고리 |

- **한 곳의 고리는 하나, 초록이 있으면 그 밖에 하나 더.** 여럿이면 `tender` > `coming` > `pending` > `rival`. 밀린 것은 앱의 카드가 말한다.
- **구석의 딱지도 하나**: 경보 > 찬 별(`isLikely`, 고리도 굵어진다) > 빈 별(`isReach`). 고리가 `coming` 같은 것이고 다른 회사도 있으면 왼쪽 위에 자홍 점이 붙는다.
- 말이 안 되는 짝(우리 자리에 별, 고리 없는 경보)은 `placeLook`이 던진다.
- **고른 곳은 꺾쇠**(`pickedLayer`)다. 이 고리들이 있는 지도에서 흰 고리(`PICKED_RING`)는 `coming`과 헷갈린다.
- **배와 `coming`은 둘 다 흰빛이다.** 고리 안의 어두운 원판(`ground`)이 배를 가린다. 빼지 않는다.
- **물결이 느린 기기에서 멈추면** `onSlow`가 한 번 불린다. 화면에 알린다.
- `scale`은 지구본에서 `지도 줌 + log2(1 / cos(가운데 위도))`다.
- 견본: `pnpm specimen <폴더>`. 판을 내기 전에 눈으로 본다. 앱의 낱말이 들어오면 `tests/no-app-words.test.ts`가 막는다.

## 보기 목록과 최근 위성 (v0.6.0)
바탕은 어느 앱에서나 같은 이름, 같은 차례다: 자동(처음), 위성 사진, 한국 상세, 어두운 지도, 야간 영상. 「최근 위성 겹치기」는 바탕이 아니라 그 위에 따로 켜는 것이다. 앱은 이름을 적지 않고 `VIEWS`를 그대로 그린다.

```ts
const why = viewBlocked(stack, id, bounds); // null이면 고를 수 있다. 아니면 까닭: 「한국 안에서만」, 「위성 사진: 키 없음」
VIEWS.map(({ id, label, hint }) => …);      // 고를 수 없는 단추는 없애지 않고 흐리게 두고 까닭을 적는다. moveend마다 다시 묻는다
RECENT_SWITCH.label;

maplibregl.addProtocol(DAYLIGHT_SCHEME, loadDaylight);     // 페이지에서 한 번. 아래 hasDaylight와 짝이다(v0.7.0)
const recent = startRecent(map, stack.recent, {
  hasDaylight: true,
  onChange: ({ caption, drawn }) => {                       // caption은 지도 구석에: 「촬영 2026-12-21 · …」, 찾는 중, 없음, 읽지 못함
    applyBasemap(map, basemap.states({ view, recent: drawn })); // 벡터 지도가 사진에 자리를 내준다
  },
});
recent.stop();
```

- **겨울의 북쪽은 사진이 없다**(v0.7.0): NASA는 해가 낮은 곳을 검은색으로 채워 준다. 12월에는 북위 56°쯤부터, 6월에는 남위 53°쯤부터다(극야보다 훨씬 넓다). `loadDaylight`가 그 검은 곳만 비워서 아래 지도가 보이게 하고, 설명 글이 어디부터 사진이 없는지 말한다. NASA의 투명 배경(WMS)도 검은색으로 오므로 쓰지 않는다. `addProtocol`을 부르지 않은 채 `hasDaylight: true`를 주면 타일이 오지 않는다.

## 사진을 찍은 날 (v0.7.0)
```ts
const dates = startPhotoDate(map, { onChange: (caption) => {} }); // 지도 구석에: 「위성 사진 촬영 2025-12-22 · Vantor」, 「위성 사진: 찍은 날 모름」
dates.stop();                                                       // 위성 사진을 그리는 동안에만 켠다
```
화면 가운데의 사진이다. Esri가 곳마다 적어 둔 날을 키 없이 묻고, 타일은 받지 않는다. 지도가 멈춘 뒤 약 2km마다 한 번만 묻는다. 타일 단계 11까지는 날짜 없는 합성이라 묻지 않고 「모름」이라고 적는다.

## 멀리서 옅게: 관과 배 (v0.7.0)
```ts
const { edge, line } = pipePaint('gasPipe', 'building', { schematic: 'schematic' }); // 굵기와 진하기가 줌을 따른다. 어림으로 그린 관은 0.4배
shipOpacity(0.9, ['==', ['get', 'kept'], true]);   // 줌 2.5 이하에서 0.4배, 줌 6부터 그대로. 조건에 맞는 배는 늘 그대로
shipShareAt(map.getZoom());                        // 지도가 직접 그리지 않는 층에 쓸 숫자
```
운영 중인 관은 수가 많아 옅고, 건설 중이거나 제안된 관은 짙다. `edge`는 사진 위에서만 켠다. 테는 한쪽 0.8px(`PIPE_EDGE`)로 다른 선보다 가늘다. 멀리서는 0.3px 관이 수천 줄이라 넓은 테가 사진을 어둡게 덮는다. 값은 `PIPE_LOOK`, `PIPE_EDGE`, `SHIP_AFAR` 한 곳이다.

## 지구본의 자리: 패널을 뺀 빈 곳의 가운데 (v0.5.0)
```ts
const camera = freeCamera(map, { left: 320 });          // 패널이 실제로 가리는 폭(px)
camera.home({ lng: 127, lat: 36 }, { duration: 0 });    // 첫 화면과 「처음 상태로」: 지구 전체가 빈 곳의 가운데에
camera.cover({ left: 320, right: 360 });                // 패널이 열리고 닫히거나 폭이 바뀔 때마다. 0.6초에 걸쳐 옮겨 간다
camera.go({ lng: 129, lat: 35 }, 9);                    // 찾은 곳, 고른 곳
camera.fit([124, 33, 132, 39]);                         // 묶음 펼치기: 서, 남, 동, 북
```

- **가리는 폭은 `coveredBy`로 구한다**: `camera.cover(coveredBy(지도.getBoundingClientRect(), [목록, 카드].map((e) => e.getBoundingClientRect())))`. 옆과 위아래 가운데 지구가 가장 크게 들어가는 쪽을 고르고, 같으면 옆이다. 어느 쪽을 비워도 지구가 200px보다 작아지면 가린 것으로 치지 않는다. 앱이 폭 640px 같은 문턱으로 정하면, 좁은 칸에서 목록이 바닥까지 펴질 때 지구가 화면 밖으로 밀린다(2026-12-24에 있었던 일).
- **카메라를 옮기는 일은 모두 여기를 거친다.** 앱이 `easeTo({ padding })`를 따로 부르면 이 여백이 지워진다. MapLibre의 `fitBounds()`는 지구본에서 어림이라 묶음의 끝이 패널 뒤로 29px 들어간 일이 있다. `fit()`은 직접 셈한다.
- 지구 전체를 보고 있을 때만 크기도 다시 맞춘다. 가까이 보고 있으면 배율은 그대로 두고 자리만 옮긴다.
- 창 크기가 바뀌면 스스로 맞춘다. 휴대폰의 아래 시트는 `bottom`으로 준다. 다 쓰면 `stop()`.
- 움직임 줄이기를 켠 사람에게는 MapLibre가 곧바로 끝 모습을 보여 준다.
- **기울이면 보는 곳이 지구의 가운데가 아니다.** `home(…, { pitch: 75 })`은 지구를 빈 곳의 가운데에 두지만, 준 곳은 위쪽 가장자리에 온다. 그곳을 보여 주려면 기울이지 않는다(기본값).

키 값은 이 저장소 어디에도 없다. 앱이 `keys()` 로 넘긴다. 공개 저장소(MIT)라 CI 토큰이 필요 없다.

## 개발

```
pnpm install
pnpm test        # vitest — 음성 대조 포함
pnpm typecheck
pnpm selftest    # 게이트가 실패할 수 있음을 증명
```

배포는 git 태그(`v0.1.0`)로 고정 의존: `"@masterchillax/globe-kit": "github:MasterChillax/globe-kit#v0.1.0"` + Next `transpilePackages`.
