# Scenario Converter

Scenario Converter는 Fountain 스타일로 작성한 시나리오 텍스트를 PDF로 변환하는 macOS 앱입니다. 표지 정보, 씬 헤딩, 지문, 캐릭터, 대사, 지시문, 트랜지션을 파싱해 구형식 또는 중앙 정렬식 시나리오 레이아웃으로 출력합니다.

이 저장소에는 standalone macOS 앱과 로컬 전용 Obsidian 플러그인이 함께 들어 있습니다. Obsidian 플러그인은 앱에 포함된 Swift PDF 변환 헬퍼를 호출하므로, 앱과 같은 PDF 출력 품질을 유지합니다.

## 주요 기능

- Fountain 스타일 시나리오 입력
- 구형식 PDF 변환
- 중앙 정렬식 PDF 변환
- PDF 미리보기 및 저장
- 표지 페이지 자동 구성
- `^^^^ ... ^^^^` 노트 영역 제외
- 노트 영역 이후의 `#` 계열 시놉시스 헤딩 제외
- Obsidian vault에 로컬 플러그인 설치
- 앱 아이콘 및 DMG 배포 파일

## 다운로드 및 실행

배포용 DMG는 빌드 후 다음 위치에 생성됩니다.

```text
dist/ScenarioConverter.dmg
```

사용 방법:

1. `ScenarioConverter.dmg`를 엽니다.
2. `convert scene.app`을 `Applications` 폴더로 드래그합니다.
3. `Applications`에서 앱을 실행합니다.
4. macOS 보안 경고가 뜨면 시스템 설정의 개인정보 및 보안에서 실행을 허용합니다.

현재 DMG는 로컬 실행 서명 빌드입니다. 다른 Mac에 안정적으로 배포하려면 Apple Developer ID 서명과 notarization이 필요합니다.

## 앱 사용법

앱은 왼쪽에 편집기, 오른쪽에 PDF 미리보기를 표시합니다.

1. 왼쪽 편집기에 시나리오를 작성합니다.
2. Settings 탭에서 포맷과 옵션을 선택합니다.
3. 오른쪽 미리보기에서 PDF 결과를 확인합니다.
4. `PDF 저장` 버튼으로 파일을 저장합니다.

### 포맷 옵션

중앙 정렬식:

- 폰트 크기
- 씬 헤딩 볼드
- 캐릭터 볼드
- 오른쪽 씬 번호 표시

구형식:

- 폰트 크기
- 씬 헤딩 볼드
- 캐릭터 볼드
- 캐릭터 이름 정렬

## Fountain 입력 예시

```fountain
# 제목
## 1고
### 2026.06.03
#### 작가 이름
##### 제작사
###### 연락처

^^^^
여기는 노트 영역입니다.
이 안의 내용은 PDF 결과물에 포함되지 않습니다.

# 이 제목도 나오지 않음
INT. 이 씬도 나오지 않음
@캐릭터
이 대사도 나오지 않음
^^^^

# 개요
## 시놉시스
### 트리트먼트
#### 이 헤딩들은 PDF에 나오지 않습니다.

INT. 카페 - 낮

지문은 이런 식으로 작성합니다.

지문과 지문은 한 줄을 비워 구분합니다.

@민수
커피 한 잔 주세요.
(잠시 머뭇거리며)
그리고 조용한 자리로 부탁합니다.

CUT TO:

>가운데 정렬할 문구<
```

## 파싱 규칙

표지:

- `#` 제목
- `##` 버전 또는 고
- `###` 작업일
- `####` 작가
- `#####` 제작사
- `######` 연락처

본문:

- `INT.` 또는 `EXT.`로 시작하는 줄은 씬 헤딩
- `.`으로 시작하는 줄도 씬 헤딩
- `@`로 시작하는 줄은 캐릭터
- 캐릭터 다음 줄은 대사
- 대사 사이의 `( ... )`는 지시문
- `:`로 끝나는 줄은 오른쪽 정렬 트랜지션
- `> ... <`는 가운데 정렬
- 그 외 일반 문장은 지문

제외 영역:

- `^^^^`로 시작해 다음 `^^^^`까지의 블록은 PDF에 포함되지 않습니다.
- 첫 제외 블록이 닫힌 뒤 나오는 `#`부터 `######`까지의 헤딩은 시놉시스용으로 보고 PDF에 포함하지 않습니다.
- Obsidian 문서 맨 앞의 YAML frontmatter도 제외됩니다.

```markdown
---
cssclasses:
  - fountain
---
```

## Obsidian 플러그인 설치

standalone 앱에서 플러그인을 설치할 수 있습니다.

1. `convert scene.app`을 실행합니다.
2. 메뉴에서 `Obsidian > Obsidian 플러그인 설치...`를 선택합니다.
3. 설치할 Obsidian vault 폴더를 선택합니다.
4. Obsidian을 재시작하거나 `Reload app without saving`을 실행합니다.
5. Community plugins에서 `Scenario Converter`를 활성화합니다.

설치 시 앱은 vault 안에 다음 폴더를 만듭니다.

```text
<vault>/.obsidian/plugins/scenario-converter
```

그리고 플러그인 설정 파일 `data.json`에 현재 앱 안의 PDF helper 경로를 기록합니다. 따라서 앱을 다른 위치로 옮기면 플러그인에서 helper를 찾지 못할 수 있습니다. 플러그인을 설치하기 전 앱을 `Applications` 폴더로 옮기는 것을 권장합니다.

### Obsidian 명령어

Command Palette에서 다음 명령을 실행합니다.

```text
컨버팅 - 구형식
컨버팅 - 중앙 정렬식
```

명령을 실행하면 저장 위치를 고르고, 현재 노트를 앱과 같은 Swift PDF 엔진으로 변환합니다. 이 플러그인은 로컬 macOS 전용입니다.

## 개발

앱 빌드:

```bash
xcodebuild -project "convert scene.xcodeproj" -scheme "convert scene" -configuration Debug -derivedDataPath ./DerivedData build
```

Obsidian 플러그인 빌드:

```bash
cd obsidian-plugin
npm install
npm run build
npm run build:helper
```

Release 앱 및 DMG 생성 예:

```bash
xcodebuild -project "convert scene.xcodeproj" -scheme "convert scene" -configuration Release -derivedDataPath ./DerivedData build
mkdir -p dist/dmg-root
cp -R "DerivedData/Build/Products/Release/convert scene.app" dist/dmg-root/
ln -s /Applications dist/dmg-root/Applications
hdiutil create -volname "Scenario Converter" -srcfolder dist/dmg-root -ov -format UDZO dist/ScenarioConverter.dmg
```

## 저장소 구조

```text
convert scene/                  macOS 앱 소스
convert scene.xcodeproj/        Xcode 프로젝트
obsidian-plugin/                Obsidian 플러그인 소스
dist/                           DMG 산출물
```

## 라이선스

현재 별도 오픈소스 라이선스가 지정되어 있지 않습니다. 따라서 저작권자의 명시적 허가 없이 복제, 배포, 수정, 재배포할 수 없습니다.

공개 배포를 원한다면 추후 MIT, Apache-2.0, GPL 등 목적에 맞는 라이선스를 선택해 `LICENSE` 파일을 추가해야 합니다.

