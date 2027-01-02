/**
 * Every word the page shows, as one interface for a language to fill in.
 *
 * A label is a string, and a sentence that carries a number or a name is a
 * function of its parts, because where those parts fall in the sentence is
 * itself part of the language. Nothing here joins a fragment of one language
 * to a fragment of another.
 *
 * `src/i18n/en.ts` and `src/i18n/vi.ts` are the catalogues, and
 * `src/i18n/index.ts` chooses between them.
 */

import type { Cardinal } from '../compass.ts'
import type { PlaceKey, RegionKey } from '../places.ts'
import type { ViewingWords } from '../viewing.ts'

/** The things the crosshair names. */
export type NameKey =
  | 'booby'
  | 'boulder'
  | 'bus'
  | 'bush'
  | 'car'
  | 'coconutCrab'
  | 'crab'
  | 'containerShip'
  | 'containerStack'
  | 'deer'
  | 'dolphin'
  | 'eagle'
  | 'egret'
  | 'elephant'
  | 'elephantBull'
  | 'elephantCalf'
  | 'ferry'
  | 'fishingBoat'
  | 'flyingFish'
  | 'gantryCrane'
  | 'goose'
  | 'ground'
  | 'gull'
  | 'hermitCrab'
  | 'holmOak'
  | 'island'
  | 'islet'
  | 'jupiter'
  | 'mars'
  | 'mercury'
  | 'moon'
  | 'mooredContainerShip'
  | 'mooredFerry'
  | 'mooredFishingBoat'
  | 'mullet'
  | 'neptune'
  | 'palm'
  | 'person'
  | 'pine'
  | 'pole'
  | 'quay'
  | 'sailingBoat'
  | 'saturn'
  | 'school'
  | 'sea'
  | 'seaBuckthorn'
  | 'seaStack'
  | 'seal'
  | 'ship'
  | 'slipwayShed'
  | 'sparrow'
  | 'stag'
  | 'starling'
  | 'stonePine'
  | 'sun'
  | 'tanker'
  | 'tower'
  | 'train'
  | 'tree'
  | 'truck'
  | 'turtle'
  | 'uranus'
  | 'venus'
  | 'whale'

/** What a thing the crosshair names is doing, where that is worth saying. */
export type StateKey =
  | 'climbing'
  | 'diving'
  | 'grazing'
  | 'hunting'
  | 'jumping'
  | 'nesting'
  | 'onWater'
  | 'onWaterWithFish'
  | 'perching'
  | 'resting'
  | 'soaring'
  | 'takingABreath'

/** A unit a distance is written in, named by what it measures. */
export interface Units {
  readonly centimetre: string
  readonly metre: string
  readonly kilometre: string
  readonly astronomical: string
  readonly lightYear: string
  readonly millionLightYears: string
  readonly billionLightYears: string
  /** How a gravity is written, as multiples of one standard gravity. */
  readonly gravity: string
  /** The short form a name of the sky writes a light-year in. */
  readonly lightYearShort: string
  /** What an angle smaller than a ten-thousandth of a degree, but not zero, is written as. */
  readonly underAngle: string
}

/** What the crosshair reports, and where the horizon is. */
export interface ReadoutWords {
  /** A thing and what is worth saying about it, as one sentence. */
  readonly thing: (name: string, parts: readonly string[]) => string
  /** The underside of a thing, seen from below the ground. */
  readonly underside: (name: string) => string
  /** A thing and what it is doing, joined as the language joins the two. */
  readonly doing: (name: string, state: string) => string
  readonly away: (distance: string) => string
  readonly fromHere: (distance: string) => string
  readonly atEyeLevel: string
  readonly aboveEyeLevel: (angle: string) => string
  readonly belowEyeLevel: (angle: string) => string
  readonly lookingLevel: string
  readonly lookingUp: (angle: string) => string
  readonly lookingDown: (angle: string) => string
  readonly sky: string
  readonly edgeOn: string
  readonly fallsAway: string
  readonly staysUnderground: string
  readonly trueColour: string
  readonly bluer: (size: string) => string
  readonly redder: (size: string) => string
  /** A vessel long enough that its length is worth reporting. */
  readonly ofLength: (name: string, metres: string) => string
  /** A name of the sky, written beside its body with how far away it is. */
  readonly skyName: (name: string, distance: string) => string
  /** An aircraft, which is named by the height it flies at. */
  readonly airliner: (feet: string, metres: string) => string
  readonly lightAircraft: (feet: string, metres: string) => string
}

/** Where the horizon is, one sentence per ground the panes show. */
export interface HorizonWords {
  readonly atEyeLevel: string
  /** Where the horizon is, for a pane that shows the plane beside the Earth. */
  readonly atEyeLevelShort: string
  readonly aboveFrame: string
  readonly belowFrame: string
  readonly groundAbove: string
  readonly earth: (angle: string, distance: string, above: boolean) => string
  readonly insideEarth: string
  readonly earthEdge: string
  readonly singleLine: string
  readonly allGround: string
  readonly allUnderside: string
  readonly ceiling: (angle: string) => string
  readonly noneButUp: string
  readonly everyLineFalls: string
  readonly undersideOnly: string
  /** The sentence for the pane showing the plane, beside the Earth's. */
  readonly plane: (sentence: string) => string
  /**
   * Both worlds in parallel projection, where the Earth clause is the same
   * whatever the camera is doing and the plane's answers it.
   */
  readonly bothInParallel: (earth: string, plane: string) => string
  /**
   * Both worlds in perspective, where the plane's claim about eye level is the
   * one being made and the Earth's dip answers it.
   */
  readonly bothInPerspective: (earth: string, plane: string) => string
}

/** What the panel says that is worked out rather than written in the markup. */
export interface PanelWords {
  /** A speed in metres a second. */
  readonly metresASecond: (n: string) => string
  /** How hard the wind blows and what that does, as the readout beside its slider puts it. */
  readonly windOut: (speed: string, force: string) => string
  /** What a wind of each force does, which is what the Beaufort scale is defined by. */
  readonly calm: string
  readonly gentleBreeze: string
  readonly freshBreeze: string
  readonly strongGale: string
  readonly storm: string
  readonly violentStorm: string
  /** The wind blowing from a direction, as the readout beside its slider puts it. */
  readonly blowingFrom: (degrees: string, direction: string) => string
  readonly eyeHeight: string
  readonly frameHeight: string
  readonly belowGround: (distance: string) => string
  readonly atYourEye: string
  readonly farther: (times: string) => string
  readonly infinite: string
  readonly off: string
  readonly paused: string
  readonly none: string
  readonly visibility: (distance: string) => string
  readonly minimize: string
  readonly expand: string
  readonly ofStops: (at: number, all: number) => string
  readonly gravityOnEarth: string
  readonly gravityNone: string
  readonly gravityTurnsBack: (distance: string, rest: string) => string
  readonly gravityCannotSink: string
  readonly gravityThinnerThanPixel: string
  readonly gravitySideBySide: string
  readonly gravityUnlimitedTime: string
  readonly skyFailed: string
  readonly skyLoading: string
  readonly skyDarkGround: string
  /**
   * What the panel reports of the frames it has just drawn. `fps` is nothing
   * where nothing has moved, and `parts` nothing where the viewer is too far
   * out for anything to live.
   */
  readonly performance: (size: string, fps: number | null, parts: string | null) => string
}

/** One stop of the tour, as its title and its paragraph. */
export interface StopWords {
  readonly t: string
  readonly p: string
}

/** The labels written in the markup, which the page replaces where it opens. */
export interface Ui {
  readonly title: string
  readonly canvas: string
  readonly sphereOfView: string
  readonly back: string
  readonly next: string
  readonly controls: string
  /** What the controls toggle says while the panel is open. */
  readonly hideControls: string
  readonly hide: string
  readonly crosshair: string
  readonly horizon: string
  readonly webglFailed: string
  /** What the page says where the driver refused one of the shaders. */
  readonly shaderRejected: (reason: string) => string
  readonly ground: string
  readonly plane: string
  readonly split: string
  readonly earth: string
  /** The height slider's mark at the ground. */
  readonly groundMark: string
  /** The height slider's mark at a standing adult's eyes. */
  readonly standingMark: string
  /** The air slider's mark at a clear day. */
  readonly clearMark: string
  /** The air slider's mark at a light mist. */
  readonly lightMistMark: string
  /** The air slider's mark at a mist. */
  readonly mistMark: string
  /** The air slider's mark at the heaviest mist short of fog. */
  readonly heavyMistMark: string
  readonly fieldOfView: string
  readonly cameraDistance: string
  readonly perspective: string
  readonly parallel: string
  readonly parallelViews: string
  readonly isometric: string
  readonly fromBelow: string
  readonly top: string
  readonly edgeOn: string
  readonly fallingLight: string
  readonly gravityOff: string
  readonly oneGravity: string
  /** The title of the section holding how the page draws. */
  readonly drawing: string
  readonly everyPixel: string
  readonly everyPixelHint: string
  /** What each of the two viewing buttons does, which is what it says. */
  readonly viewing: ViewingWords
  /** What the button in the page's chrome that takes a picture does. */
  readonly takePicture: string
  /** The title of the dialog holding the picture just taken. */
  readonly picture: string
  /** What the picture in that dialog is to a reader who hears the page. */
  readonly pictureAlt: string
  readonly pictureCopy: string
  readonly pictureSave: string
  readonly pictureOpen: string
  /** Said once the picture is on the clipboard. */
  readonly pictureCopied: string
  /** Said where the browser would not take the picture, which leaves it to the reader. */
  readonly pictureManual: string
  /** The title of the dialog holding the share link. */
  readonly share: string
  /** What the button that opens the share dialog does. */
  readonly shareOpen: string
  /** What the button that shuts a dialog does. */
  readonly close: string
  readonly shareHint: string
  /**
   * What each checkbox of the share dialog is called: the name of the part of
   * the setup it leaves in or out, and beside it the sentence the browser
   * shows when the pointer rests on the box.
   */
  readonly shareView: string
  readonly shareViewHint: string
  readonly shareWorld: string
  readonly shareWorldHint: string
  readonly shareLife: string
  readonly shareLifeHint: string
  readonly shareOverlay: string
  readonly shareOverlayHint: string
  readonly shareUi: string
  readonly shareUiHint: string
  readonly shareLang: string
  readonly shareLangHint: string
  readonly shareCopy: string
  /** What the box holding the link is called to a reader who hears the page. */
  readonly shareLinkLabel: string
  /** Said once the link is on the clipboard. */
  readonly shareCopied: string
  /** Said where the browser refused the clipboard, leaving the link to be copied by hand. */
  readonly shareManual: string
  /** Said where the setup reaches further than a link can carry. */
  readonly shareTooFar: string
  /** Said where nothing is left checked, so the link would carry no setup at all. */
  readonly shareNothing: string
  /** Said on a visit opened from a share link. */
  readonly shareVisit: string
  /** Said where the link was written by a newer page than this one. */
  readonly shareNewer: string
  /** Said where what follows the `#` is not a share link at all. */
  readonly shareUnread: string
  /** The title of the section holding the wind. */
  readonly wind: string
  readonly breezeMark: string
  readonly setBreeze: string
  readonly freshMark: string
  readonly setFresh: string
  readonly galeMark: string
  readonly setGale: string
  readonly stormMark: string
  readonly setStorm: string
  /** What the control for the bearing the wind blows from is called. */
  readonly windFrom: string
  /** The four directions as the wind's compass labels them, which a sentence does not. */
  readonly windNorth: string
  readonly windEast: string
  readonly windSouth: string
  readonly windWest: string
  readonly setWindNorth: string
  readonly setWindEast: string
  readonly setWindSouth: string
  readonly setWindWest: string
  /** The title of the section holding the grid on the ground. */
  readonly grid: string
  readonly gridOff: string
  readonly gridLines: string
  readonly gridSquares: string
  readonly gridBoth: string
  /** What the slider for how strongly the grid is drawn is called. */
  readonly gridInk: string
  readonly gridPlain: string
  readonly setGridPlain: string
  readonly setOneGravity: string
  /** What the mark for a solar-mass horizon on the gravity slider reads. */
  readonly solarHorizon: string
  readonly setSolarHorizon: string
  readonly shiftColours: string
  readonly air: string
  readonly life: string
  readonly traffic: string
  readonly ships: string
  readonly birds: string
  readonly sea: string
  readonly plants: string
  readonly move: string
  readonly trainHint: string
  readonly sky: string
  readonly stars: string
  readonly planets: string
  readonly galaxies: string
  readonly names: string
  readonly overlays: string
  readonly eyeLine: string
  readonly keysDrag: string
  readonly keysMove: string
  readonly keysFaster: string
  readonly keysHeight: string
  /** What Enter does, beside its key cap in the list of controls. */
  readonly keysImmerse: string
  /** What Alt with Enter does, beside its key caps in the list of controls. */
  readonly keysFill: string
  readonly creditsStars: string
  readonly creditsGalaxies: string
  readonly creditsRest: string
  /** What the link to the repository is called, for a reader who cannot see it. */
  /** What the map in the corner is called, for a reader who cannot see it. */
  readonly minimap: string
  /** The field of view that shows what an eye would see through the frame. */
  readonly naturalMark: string
  /** What each slider mark sets when it is pressed. */
  readonly setNatural: string
  readonly setGround: string
  readonly setStanding: string
  readonly setClear: string
  readonly setLightMist: string
  readonly setMist: string
  readonly setHeavyMist: string
  /** What the map's zoom buttons do, for a reader who cannot see them. */
  readonly mapIn: string
  readonly mapOut: string
  readonly source: string
  readonly language: string
  readonly languageAuto: string
  readonly languageEnglish: string
  readonly languageVietnamese: string
  /** What the overlay writes beside the eye-level line and over each pane. */
  readonly eyeLevelTag: string
  readonly planeTag: string
  readonly earthTag: string
  /** The note shown once the setup no longer matches any tour stop. */
  readonly freeTitle: string
  readonly freeText: string
}

/** Everything one language says. */
export interface Say {
  /** The BCP 47 tag this catalogue writes its numbers and its markup in. */
  readonly tag: string
  readonly ui: Ui
  readonly unit: Units
  readonly readout: ReadoutWords
  readonly horizon: HorizonWords
  readonly panel: PanelWords
  /** What each stretch of the plane is called. */
  readonly region: Readonly<Record<RegionKey, string>>
  /** What each built thing on the plane is called. */
  readonly place: Readonly<Record<PlaceKey, string>>
  /** What each direction is called. */
  readonly compass: Readonly<Record<Cardinal, string>>
  /** The letter each direction is marked with, where a name will not fit. */
  readonly compassMark: Readonly<Record<Cardinal, string>>
  readonly name: Readonly<Record<NameKey, string>>
  readonly state: Readonly<Record<StateKey, string>>
  /** One entry per stop of the tour, in the order the tour visits them. */
  readonly stops: readonly StopWords[]
}
