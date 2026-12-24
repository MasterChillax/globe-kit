export type { Usage, Exposure, Platform, Provider, Registry, License, Denied, Waiver, TimedWaiver, DecidedWaiver } from './types';
// Client-safe: nothing below may reach a node built-in (tests/client-safe.test.ts, scripts/browser-check.ts).
// Disk access lives in './node' (`@masterchillax/globe-kit/node`).
export { loadRegistry, assertRegistry, deniedReason, hostOf } from './registry';
export { resolveStack, keysFrom, rasterDrawnAt } from './resolve-stack';
export type { AppProfile, ResolvedStack, RasterSourceSpec, RasterLayerSpec, DropReason } from './resolve-stack';
export { firstSymbolLayerId, insertUnderLabels, fillsAboveAnchor } from './anchors';
export type { StyleLayerLike } from './anchors';
export { resolveBasemapStyleUrl } from './style-url';
export { sourceNotices, validateStyleMin } from './validate-style';
export { WAIVER_NOTICE_DAYS, waiverNotices, waiverState, withWaivers } from './waivers';
export type { WaiverState } from './waivers';
export type { NoticeRule, SourceNotice, StyleLike, Violation, Rule, ValidateOptions } from './validate-style';
export { buildNotices } from './licenses';
export { AUTO_FADE, BASEMAP_IDS, KOREA_FROM, PHOTO_BANDS, PHOTO_FAILURES_TO_STOP, PHOTO_LINE_OPACITY, PHOTO_REFUSED_NOTE, PHOTO_STOPPED_NOTE, applyBasemap, askPhotoKey, createBasemap, droppedNotes, koreaPhotoFits, watchPhotos } from './basemap';
export type { Basemap, BasemapChoice, BasemapMap, BasemapStyle, BasemapView, LayerState, PhotoEvent, PhotoEvents, PhotoKeyAnswer, StyleLayer, ZoomRange } from './basemap';
export { RECENT_LAYER, browserPorts, datesFrom, newestPicture, readPicture, recentCaption, recentDatesUrl, recentLayer, recentTileUrl } from './recent';
export type { RecentImagery, RecentLayer, RecentPick, RecentPorts } from './recent';
export { LABEL_PREFERENCE, HANGUL_NAME, SEA_NAME_PAINT_DARK, labelTextField, localizeLabels, readableNames, readsName, seaNameLayerFrom } from './labels';
export type { LayerLike, SymbolLayerSpec, Expression } from './labels';
export { PHOTO_TONES } from './tone';
export type { PhotoTone } from './tone';
export { BLINDNESSES, COLOUR_LIMITS, closeColours, colourDistance, contrast } from './colour-check';
export type { Blindness, CloseColours } from './colour-check';
export * from './look';
export { MARK_PIXEL_RATIO, alertImage, groupImage, markImage } from './mark-image';
export { MOST_WAVES, PULSE_MS, pulseReach, pulseSpots, pulseValues, startPulse } from './pulse';
export type { Pulse, PulseMap, PulseSpot } from './pulse';
