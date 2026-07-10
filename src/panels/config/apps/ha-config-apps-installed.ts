import {
  mdiAlertDecagramOutline,
  mdiArrowUpBoldCircle,
  mdiArrowUpBoldCircleOutline,
  mdiFilterVariant,
  mdiFlask,
  mdiPuzzle,
  mdiRefresh,
  mdiStorePlus,
} from "@mdi/js";
import type { CSSResultGroup, TemplateResult } from "lit";
import { css, html, LitElement, nothing } from "lit";
import { customElement, property, state } from "lit/decorators";
import memoizeOne from "memoize-one";
import { navigate } from "../../../common/navigate";
import { caseInsensitiveStringCompare } from "../../../common/string/compare";
import "../../../components/ha-button";
import "../../../components/ha-card";
import "../../../components/ha-dropdown";
import type { HaDropdownSelectEvent } from "../../../components/ha-dropdown";
import "../../../components/ha-dropdown-item";
import "../../../components/ha-icon-button";
import "../../../components/ha-svg-icon";
import "../../../components/input/ha-input-search";
import type {
  HassioAddonInfo,
  HassioAddonsInfo,
} from "../../../data/hassio/addon";
import {
  fetchHassioAddonsInfo,
  reloadHassioAddons,
} from "../../../data/hassio/addon";
import { extractApiErrorMessage } from "../../../data/hassio/common";
import { showAlertDialog } from "../../../dialogs/generic/show-dialog-box";
import "../../../layouts/hass-error-screen";
import "../../../layouts/hass-loading-screen";
import "../../../layouts/hass-subpage";
import type { HomeAssistant, Route } from "../../../types";
import { getAppDisplayName } from "./common/app";
import "./components/supervisor-apps-card-content";
import type { AppTag } from "./components/supervisor-apps-card-content";
import { supervisorAppsStyle } from "./resources/supervisor-apps-style";

type AppFilter = "running" | "stopped" | "update_available";

const APP_FILTERS: AppFilter[] = ["running", "stopped", "update_available"];

@customElement("ha-config-apps-installed")
export class HaConfigAppsInstalled extends LitElement {
  @property({ attribute: false }) public hass!: HomeAssistant;

  @property({ type: Boolean }) public narrow = false;

  @property({ attribute: false }) public route!: Route;

  @state() private _addonInfo?: HassioAddonsInfo;

  @state() private _filter?: string;

  @state() private _activeFilters: AppFilter[] = [];

  @state() private _error?: string;

  protected firstUpdated() {
    this._loadData();
  }

  protected render(): TemplateResult {
    if (this._error) {
      return html`
        <hass-error-screen
          .hass=${this.hass}
          .error=${this._error}
        ></hass-error-screen>
      `;
    }

    if (!this._addonInfo) {
      return html`
        <hass-loading-screen
          .hass=${this.hass}
          .narrow=${this.narrow}
        ></hass-loading-screen>
      `;
    }

    const addons = this._getAddons(
      this._addonInfo.addons,
      this._filter,
      this._activeFilters
    );

    return html`
      <hass-subpage
        .hass=${this.hass}
        .narrow=${this.narrow}
        .route=${this.route}
        back-path="/config"
        .header=${this.hass.localize("ui.panel.config.apps.caption")}
      >
        <ha-icon-button
          slot="toolbar-icon"
          @click=${this._handleCheckUpdates}
          .path=${mdiRefresh}
          .label=${this.hass.localize(
            "ui.panel.config.apps.store.check_updates"
          )}
        ></ha-icon-button>
        <div class="search">
          <ha-input-search
            appearance="outlined"
            .value=${this._filter}
            @input=${this._handleSearchChange}
          >
          </ha-input-search>
          <div class="filters">
            ${
              this._activeFilters.length
                ? html`<div class="active-filters">
                    ${this.hass.localize(
                      "ui.panel.config.apps.installed.active_filters",
                      { number: this._activeFilters.length }
                    )}
                    <ha-button
                      appearance="plain"
                      size="s"
                      @click=${this._clearFilters}
                    >
                      ${this.hass.localize("ui.common.clear")}
                    </ha-button>
                  </div>`
                : nothing
            }
            <div class="menu-badge-container">
              ${
                this._activeFilters.length
                  ? html`<span class="badge"
                      >${this._activeFilters.length}</span
                    >`
                  : nothing
              }
              <ha-dropdown multi @wa-select=${this._handleFilterSelect}>
                <ha-icon-button
                  slot="trigger"
                  .label=${this.hass.localize("ui.common.menu")}
                  .path=${mdiFilterVariant}
                ></ha-icon-button>
                ${APP_FILTERS.map(
                  (filter) => html`
                    <ha-dropdown-item
                      type="checkbox"
                      .checked=${this._activeFilters.includes(filter)}
                      .value=${filter}
                    >
                      ${this._getFilterLabel(filter)}
                    </ha-dropdown-item>
                  `
                )}
              </ha-dropdown>
            </div>
          </div>
        </div>
        <div class="content">
          ${
            addons.length === 0
              ? html`
                  <ha-card outlined>
                    <div class="card-content">
                      ${
                        this._addonInfo.addons.length === 0
                          ? html`
                              <button class="link" @click=${this._openStore}>
                                ${this.hass.localize(
                                  "ui.panel.config.apps.installed.no_apps"
                                )}
                              </button>
                            `
                          : this.hass.localize(
                              "ui.panel.config.apps.installed.no_results"
                            )
                      }
                    </div>
                  </ha-card>
                `
              : addons.map(
                  (addon) => html`
                    <ha-card
                      role="button"
                      tabindex="0"
                      outlined
                      .addon=${addon}
                      @click=${this._addonTapped}
                      aria-label=${getAppDisplayName(addon.name, addon.stage)}
                    >
                      <div class="card-content">
                        <supervisor-apps-card-content
                          .hass=${this.hass}
                          .title=${addon.name}
                          .stage=${addon.stage}
                          .description=${addon.description}
                          available
                          .tags=${this._getAppTags(addon)}
                          .state=${addon.state}
                          .icon=${
                            addon.update_available
                              ? mdiArrowUpBoldCircle
                              : mdiPuzzle
                          }
                          .iconTitle=${
                            addon.state !== "started"
                              ? this.hass.localize(
                                  "ui.panel.config.apps.installed.app_stopped"
                                )
                              : addon.update_available
                                ? this.hass.localize(
                                    "ui.panel.config.apps.installed.app_update_available"
                                  )
                                : this.hass.localize(
                                    "ui.panel.config.apps.installed.app_running"
                                  )
                          }
                          .iconImage=${
                            addon.icon
                              ? `/api/hassio/addons/${addon.slug}/icon`
                              : undefined
                          }
                        ></supervisor-apps-card-content>
                      </div>
                    </ha-card>
                  `
                )
          }
        </div>

        <ha-button size="l" href="/config/apps/available">
          <ha-svg-icon slot="start" .path=${mdiStorePlus}></ha-svg-icon>
          ${this.hass.localize("ui.panel.config.apps.installed.add_app")}
        </ha-button>
      </hass-subpage>
    `;
  }

  private _getAddons = memoizeOne(
    (
      addons: HassioAddonInfo[],
      filter?: string,
      activeFilters: AppFilter[] = []
    ) => {
      let filteredAddons = addons;
      if (filter) {
        const lowerCaseFilter = filter.toLowerCase();
        filteredAddons = filteredAddons.filter(
          (addon) =>
            addon.name.toLowerCase().includes(lowerCaseFilter) ||
            addon.description.toLowerCase().includes(lowerCaseFilter) ||
            addon.slug.toLowerCase().includes(lowerCaseFilter)
        );
      }
      const running = activeFilters.includes("running");
      const stopped = activeFilters.includes("stopped");
      if (running !== stopped) {
        filteredAddons = filteredAddons.filter((addon) =>
          running ? addon.state === "started" : addon.state !== "started"
        );
      }
      if (activeFilters.includes("update_available")) {
        filteredAddons = filteredAddons.filter(
          (addon) => addon.update_available
        );
      }
      return filteredAddons.sort((a, b) =>
        caseInsensitiveStringCompare(a.name, b.name, this.hass.locale.language)
      );
    }
  );

  private _getFilterLabel(filter: AppFilter): string {
    return filter === "running"
      ? this.hass.localize(
          "ui.panel.config.apps.dashboard.capability.state.started"
        )
      : filter === "stopped"
        ? this.hass.localize(
            "ui.panel.config.apps.dashboard.capability.state.stopped"
          )
        : this.hass.localize("ui.panel.config.apps.state.update_available");
  }

  private _handleFilterSelect(ev: HaDropdownSelectEvent<AppFilter>) {
    const filter = ev.detail.item.value;
    this._activeFilters = this._activeFilters.includes(filter)
      ? this._activeFilters.filter((active) => active !== filter)
      : [...this._activeFilters, filter];
  }

  private _clearFilters() {
    this._activeFilters = [];
  }

  private _handleSearchChange(ev: InputEvent) {
    this._filter = (ev.target as HTMLInputElement).value;
  }

  private async _loadData(): Promise<void> {
    try {
      this._addonInfo = await fetchHassioAddonsInfo(this.hass);
    } catch (err: any) {
      this._error =
        err.message || this.hass.localize("ui.panel.config.apps.error_loading");
    }
  }

  private async _handleCheckUpdates() {
    try {
      await reloadHassioAddons(this.hass);
    } catch (err) {
      showAlertDialog(this, {
        text: extractApiErrorMessage(err),
      });
    } finally {
      this._loadData();
    }
  }

  private _addonTapped(ev: Event): void {
    const addon = (ev.currentTarget as any).addon as HassioAddonInfo;
    navigate(`/config/app/${addon.slug}/info`);
  }

  private _openStore(): void {
    navigate("/config/apps/available");
  }

  private _getAppTags(addon: HassioAddonInfo): AppTag[] {
    const labels: AppTag[] = [];

    if (addon.update_available) {
      labels.push({
        label: this.hass.localize(
          `ui.panel.config.apps.state.update_available`
        ),
        variant: "brand",
        iconPath: mdiArrowUpBoldCircleOutline,
      });
    }
    if (addon.stage !== "stable") {
      labels.push({
        label: this.hass.localize(
          `ui.panel.config.apps.dashboard.capability.stages.${addon.stage}`
        ),
        variant: addon.stage === "experimental" ? "warning" : "danger",
        iconPath:
          addon.stage === "experimental" ? mdiFlask : mdiAlertDecagramOutline,
      });
    }

    return labels;
  }

  static styles: CSSResultGroup = [
    supervisorAppsStyle,
    css`
      :host {
        display: block;
        height: 100%;
        background-color: var(--primary-background-color);
      }

      ha-card {
        cursor: pointer;
        overflow: hidden;
      }

      ha-card:hover {
        background-color: var(--ha-color-fill-neutral-quiet-resting);
      }

      .search {
        display: flex;
        align-items: center;
        gap: var(--ha-space-2);
        width: 100%;
        height: 56px;
        position: sticky;
        top: 0;
        z-index: 2;
        background-color: var(--primary-background-color);
        padding: 0 var(--ha-space-4);
        box-sizing: border-box;
        border-bottom: 1px solid var(--divider-color);
      }

      ha-input-search {
        flex: 1;
        min-width: 0;
      }

      .filters {
        display: flex;
        align-items: center;
        color: var(--primary-text-color);
      }

      .active-filters {
        color: var(--primary-text-color);
        display: flex;
        align-items: center;
        padding: 2px 2px 2px 8px;
        line-height: 1;
        padding-inline-start: 8px;
        padding-inline-end: 2px;
        font-size: var(--ha-font-size-m);
        width: max-content;
        cursor: initial;
        direction: var(--direction);
        height: 32px;
        background-color: var(--ha-color-fill-primary-normal-resting);
        border-radius: var(--ha-border-radius-sm);
      }

      .active-filters ha-button {
        margin-left: 8px;
        margin-inline-start: 8px;
        margin-inline-end: initial;
        direction: var(--direction);
      }

      .menu-badge-container {
        position: relative;
      }

      .badge {
        min-width: 20px;
        min-height: 20px;
        border-radius: var(--ha-border-radius-circle);
        font-weight: var(--ha-font-weight-normal);
        background-color: var(--primary-color);
        display: flex;
        align-items: center;
        justify-content: center;
        color: var(--text-primary-color);
        position: absolute;
        right: 0px;
        top: 4px;
        font-size: var(--ha-font-size-s);
      }

      ha-dropdown {
        margin-left: 8px;
        margin-inline-start: 8px;
        margin-inline-end: initial;
        direction: var(--direction);
      }

      ha-dropdown ha-icon-button {
        color: var(--primary-text-color);
      }

      .content {
        padding: var(--ha-space-4);
        margin-bottom: var(--ha-space-18);
        gap: var(--ha-space-4);
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(min(336px, 100%), 1fr));
      }

      .card-content {
        padding: var(--ha-space-4) var(--ha-space-4) var(--ha-space-2);
      }

      button.link {
        color: var(--primary-color);
        background: none;
        border: none;
        padding: 0;
        font: inherit;
        text-align: left;
        text-decoration: underline;
        cursor: pointer;
      }

      ha-button[size="l"] {
        position: fixed;
        right: calc(var(--ha-space-4) + var(--safe-area-inset-right));
        bottom: calc(var(--ha-space-4) + var(--safe-area-inset-bottom));
        inset-inline-end: calc(
          var(--ha-space-4) + var(--safe-area-inset-right)
        );
        inset-inline-start: initial;
        z-index: 1;
        --ha-button-box-shadow: var(--ha-box-shadow-l);
      }
    `,
  ];
}

declare global {
  interface HTMLElementTagNameMap {
    "ha-config-apps-installed": HaConfigAppsInstalled;
  }
}
