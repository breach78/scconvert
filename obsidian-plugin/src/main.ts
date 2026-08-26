import { Notice, Plugin, PluginSettingTab, Setting, type App } from "obsidian";
import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import {
  DEFAULT_SETTINGS,
  type KoreanCharacterAlignment,
  type ScenarioConverterSettings,
  type ScenarioFormat
} from "./settings";

const execFileAsync = promisify(execFile);

export default class ScenarioConverterPlugin extends Plugin {
  settings: ScenarioConverterSettings = DEFAULT_SETTINGS;

  async onload(): Promise<void> {
    await this.loadSettings();
    this.addSettingTab(new ScenarioConverterSettingTab(this.app, this));

    this.addCommand({
      id: "convert-korean-scenario",
      name: "컨버팅 - 구형식",
      callback: () => this.exportActiveNote("korean")
    });

    this.addCommand({
      id: "convert-centered-scenario",
      name: "컨버팅 - 중앙 정렬식",
      callback: () => this.exportActiveNote("centered")
    });
  }

  async loadSettings(): Promise<void> {
    this.settings = {
      ...DEFAULT_SETTINGS,
      ...(await this.loadData())
    };
  }

  async saveSettings(): Promise<void> {
    await this.saveData(this.settings);
  }

  private async exportActiveNote(format: ScenarioFormat): Promise<void> {
    const file = this.app.workspace.getActiveFile();
    if (!file) {
      new Notice("활성 노트가 없습니다.");
      return;
    }

    const appPath = this.getAppPath();
    if (!appPath) {
      new Notice("시나리오 완고 앱 경로를 찾을 수 없습니다. 앱 설정에서 플러그인을 다시 설치하세요.");
      return;
    }

    const source = await this.app.vault.read(file);
    const outputPath = await choosePdfPath(defaultExportName(source, file.basename));
    if (!outputPath) {
      return;
    }

    const workingDir = await mkdtemp(join(tmpdir(), "scconvert-"));
    const inputPath = join(workingDir, "input.md");
    const settingsPath = join(workingDir, "settings.json");

    try {
      await writeFile(inputPath, source, "utf8");
      await writeFile(settingsPath, JSON.stringify(this.settings), "utf8");

      await execFileAsync(appPath, [
        "--export-pdf", inputPath, outputPath,
        "--format", format,
        "--settings", settingsPath
      ], {
        env: {
          ...process.env,
          SCONVERT_DISABLE_NATIVE_HELPER: "1"
        }
      });

      new Notice(`PDF 저장 완료: ${outputPath}`);
    } catch (error) {
      console.error(error);
      new Notice("PDF 저장에 실패했습니다. 개발자 콘솔을 확인하세요.");
    } finally {
      await rm(workingDir, { recursive: true, force: true });
    }
  }

  private getAppPath(): string | null {
    return this.settings.appPath?.trim() || null;
  }
}

class ScenarioConverterSettingTab extends PluginSettingTab {
  constructor(app: App, private readonly plugin: ScenarioConverterPlugin) {
    super(app, plugin);
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl("h2", { text: "시나리오 완고" });

    this.addCenteredSection(containerEl);
    this.addKoreanSection(containerEl);
    this.addAppSection(containerEl);
  }

  private addCenteredSection(containerEl: HTMLElement): void {
    containerEl.createEl("h3", { text: "중앙 정렬식" });

    addNumberSetting(
      containerEl,
      "폰트 크기",
      this.plugin.settings.centeredFontSize,
      async (value) => {
        this.plugin.settings.centeredFontSize = value;
        await this.plugin.saveSettings();
      }
    );

    addToggle(containerEl, "표지 제목 볼드", this.plugin.settings.centeredIsTitleBold, async (value) => {
      this.plugin.settings.centeredIsTitleBold = value;
      await this.plugin.saveSettings();
    });

    addToggle(containerEl, "씬 헤딩 볼드", this.plugin.settings.centeredIsSceneHeadingBold, async (value) => {
      this.plugin.settings.centeredIsSceneHeadingBold = value;
      await this.plugin.saveSettings();
    });

    addToggle(containerEl, "캐릭터 볼드", this.plugin.settings.centeredIsCharacterBold, async (value) => {
      this.plugin.settings.centeredIsCharacterBold = value;
      await this.plugin.saveSettings();
    });

    addToggle(containerEl, "트랜지션 볼드", this.plugin.settings.centeredIsTransitionBold, async (value) => {
      this.plugin.settings.centeredIsTransitionBold = value;
      await this.plugin.saveSettings();
    });

    addToggle(containerEl, "오른쪽 씬 번호 표시", this.plugin.settings.centeredShowRightSceneNumber, async (value) => {
      this.plugin.settings.centeredShowRightSceneNumber = value;
      await this.plugin.saveSettings();
    });
  }

  private addKoreanSection(containerEl: HTMLElement): void {
    containerEl.createEl("h3", { text: "구형식" });

    addNumberSetting(
      containerEl,
      "폰트 크기",
      this.plugin.settings.koreanFontSize,
      async (value) => {
        this.plugin.settings.koreanFontSize = value;
        await this.plugin.saveSettings();
      }
    );

    addToggle(containerEl, "표지 제목 볼드", this.plugin.settings.koreanIsTitleBold, async (value) => {
      this.plugin.settings.koreanIsTitleBold = value;
      await this.plugin.saveSettings();
    });

    addToggle(containerEl, "씬 헤딩 볼드", this.plugin.settings.koreanIsSceneBold, async (value) => {
      this.plugin.settings.koreanIsSceneBold = value;
      await this.plugin.saveSettings();
    });

    addToggle(containerEl, "캐릭터 볼드", this.plugin.settings.koreanIsCharacterBold, async (value) => {
      this.plugin.settings.koreanIsCharacterBold = value;
      await this.plugin.saveSettings();
    });

    addToggle(containerEl, "트랜지션 볼드", this.plugin.settings.koreanIsTransitionBold, async (value) => {
      this.plugin.settings.koreanIsTransitionBold = value;
      await this.plugin.saveSettings();
    });

    new Setting(containerEl)
      .setName("캐릭터 이름 정렬")
      .addDropdown((dropdown) => dropdown
        .addOption("right", "오른쪽")
        .addOption("left", "왼쪽")
        .setValue(this.plugin.settings.koreanCharacterAlignment)
        .onChange(async (value) => {
          this.plugin.settings.koreanCharacterAlignment = value as KoreanCharacterAlignment;
          await this.plugin.saveSettings();
        }));
  }

  private addAppSection(containerEl: HTMLElement): void {
    containerEl.createEl("h3", { text: "앱 연결" });

    new Setting(containerEl)
      .setName("앱 실행 파일")
      .setDesc("시나리오 완고 앱에서 설치하면 자동으로 기록됩니다.")
      .addText((text) => text
        .setValue(this.plugin.settings.appPath ?? "")
        .setPlaceholder("/Applications/Wango.app/Contents/MacOS/Wango")
        .onChange(async (value) => {
          this.plugin.settings.appPath = value.trim();
          await this.plugin.saveSettings();
        }));
  }
}

function addNumberSetting(
  containerEl: HTMLElement,
  name: string,
  value: number,
  onChange: (value: number) => Promise<void>
): void {
  new Setting(containerEl)
    .setName(name)
    .addText((text) => text
      .setValue(String(value))
      .setPlaceholder("12")
      .onChange(async (rawValue) => {
        const parsed = Number(rawValue);
        if (!Number.isFinite(parsed) || parsed < 8 || parsed > 24) {
          return;
        }
        await onChange(parsed);
      }));
}

function addToggle(
  containerEl: HTMLElement,
  name: string,
  value: boolean,
  onChange: (value: boolean) => Promise<void>
): void {
  new Setting(containerEl)
    .setName(name)
    .addToggle((toggle) => toggle
      .setValue(value)
      .onChange(onChange));
}

function defaultExportName(source: string, fallbackName: string): string {
  const content = stripFrontmatter(source);
  const title = content.match(/^#(?!#)\s*(.+)$/m)?.[1]?.trim();
  const revision = content.match(/^##(?!#)\s*(.+)$/m)?.[1]?.trim();
  const baseName = [title, revision].filter(Boolean).join(" ") || fallbackName;
  const safeName = baseName.replace(/[\/\\:?*"<>|]/g, "");
  const now = new Date();
  const timestamp = [
    now.getFullYear(),
    pad(now.getMonth() + 1),
    pad(now.getDate()),
    "_",
    pad(now.getHours()),
    pad(now.getMinutes())
  ].join("");

  return `${safeName}_${timestamp}.pdf`;
}

function stripFrontmatter(source: string): string {
  return source.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---\r?\n/, "");
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

async function choosePdfPath(defaultName: string): Promise<string | null> {
  const electron = window.require?.("electron") as ElectronApi | undefined;
  const dialog = electron?.remote?.dialog ?? electron?.dialog;
  if (!dialog?.showSaveDialog) {
    new Notice("PDF 저장은 Obsidian 데스크톱 앱에서만 지원됩니다.");
    return null;
  }

  const result = await dialog.showSaveDialog({
    title: "PDF 저장",
    defaultPath: defaultName,
    filters: [{ name: "PDF", extensions: ["pdf"] }]
  });

  return result.canceled || !result.filePath ? null : result.filePath;
}

interface ElectronApi {
  dialog?: ElectronDialog;
  remote?: {
    dialog?: ElectronDialog;
  };
}

interface ElectronDialog {
  showSaveDialog(options: {
    title: string;
    defaultPath: string;
    filters: Array<{ name: string; extensions: string[] }>;
  }): Promise<{ canceled: boolean; filePath?: string }>;
}
