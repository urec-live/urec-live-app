import Mapbox, {
  Camera,
  CameraGestureObserver,
  CircleLayer,
  CircleLayerStyle,
  FillLayer,
  FillLayerStyle,
  Images,
  LineLayer,
  MapView,
  MarkerView,
  ShapeSource,
  StyleImport,
  SymbolLayer,
  SymbolLayerStyle,
} from "@rnmapbox/maps";
import React, { useMemo, useRef } from "react";
import { StyleSheet, useWindowDimensions } from "react-native";
import MachineBubble, { TAIL } from "@/components/equipment/MachineBubble";
import { isOutOfOrder, OUT_OF_ORDER_COLOR } from "@/constants/machineStatus";
import {
  centreShowing,
  INDOOR_FLOORS,
  INDOOR_GEOJSON,
  INDOOR_OVERVIEW,
  LEVEL_1,
  OPEN_CLASSES,
  squareAround,
  toLngLat,
  zoomToFit,
} from "@/constants/indoorVenue";
import type { MachineDto } from "@/services/machineAPI";
import { equipmentKind, kindColor } from "@/utils/equipmentKind";
import { areaColors, ViewInsets } from "@/utils/equipmentMap";
import type { Placed } from "@/utils/indoorPlacement";

const token = process.env.EXPO_PUBLIC_MAPBOX_TOKEN;
/** Without a token the Equipment tab keeps the SVG floor map. */
export const indoorMapEnabled = !!token;
if (token) {
  void Mapbox.setAccessToken(token);
  Mapbox.setTelemetryEnabled(false);
}

const EDGE = 16;
const PITCH_3D = 50;
const FOCUS_ZOOM = 20.9; // about 14 m across a phone: a selected machine and its neighbours
const NO_PADDING = { paddingTop: 0, paddingBottom: 0, paddingLeft: 0, paddingRight: 0 };
// Members face west walking in, so the map starts turned 90° clockwise from north-up.
// Set once: later fits keep whatever rotation the member gave it.
const START = { heading: 270 };
/** Where the member left a floor's view: its centre, zoom and tilt (rotation isn't kept per floor). */
type Spot = { center: number[]; zoom: number; pitch: number };
const ROOM_COLOR = [
  "match",
  ["get", "class"],
  ...Object.entries(areaColors).flat(),
  "wall",
  "#A9B5AE",
  areaColors.room,
] as unknown as FillLayerStyle["fillColor"];
// Round badges by kind of machine, drawn by scripts/render-equipment-icons.mjs. Prefixed, because the
// map style brings icons of its own.
const BADGES = {
  "badge-bench": require("@/assets/equipment/bench.png"),
  "badge-bike": require("@/assets/equipment/bike.png"),
  "badge-cable": require("@/assets/equipment/cable.png"),
  "badge-climber": require("@/assets/equipment/climber.png"),
  "badge-core": require("@/assets/equipment/core.png"),
  "badge-elliptical": require("@/assets/equipment/elliptical.png"),
  "badge-functional": require("@/assets/equipment/functional.png"),
  "badge-legs": require("@/assets/equipment/legs.png"),
  "badge-machine": require("@/assets/equipment/machine.png"),
  "badge-pullup": require("@/assets/equipment/pullup.png"),
  "badge-rack": require("@/assets/equipment/rack.png"),
  "badge-rower": require("@/assets/equipment/rower.png"),
  "badge-storage": require("@/assets/equipment/storage.png"),
  "badge-stretch": require("@/assets/equipment/stretch.png"),
  "badge-treadmill": require("@/assets/equipment/treadmill.png"),
  "badge-upper": require("@/assets/equipment/upper.png"),
  "badge-weights": require("@/assets/equipment/weights.png"),
  "badge-wrench": require("@/assets/equipment/wrench.png"),
};
const SELECTED_SIZE = 1.25;
const SELECTED_RADIUS = 18 * SELECTED_SIZE; // a badge is 36 across at size 1
const BUBBLE_GAP = SELECTED_RADIUS + TAIL; // from a bubble's card down to the middle of its machine
const BUBBLE_ANCHOR = { x: 0.5, y: 1 };
// Machines stand about 1 to 1.4 m apart, so markers grow with the floor: dots until a badge's icon can
// be read, then badges that just about touch in the tightest rows, then names.
const BADGE_ZOOM = 19.5;
const NAME_ZOOM = 20.7;
const NEVER = 24; // past the map's own maxZoomLevel
// The last stop is for the overview, whose dots stay dots.
const DOT_RADIUS: CircleLayerStyle["circleRadius"] = ["interpolate", ["linear"], ["zoom"], 17, 2, 19, 4.5, BADGE_ZOOM, 6, 21, 10];
const BADGE_SIZE: SymbolLayerStyle["iconSize"] = ["interpolate", ["linear"], ["zoom"], BADGE_ZOOM, 0.36, 20, 0.5, 21, 0.85, 22, 1.1];
// In text sizes below the badge's middle. Any closer and the badge itself keeps its name from showing.
const NAME_OFFSET: SymbolLayerStyle["textOffset"] = ["interpolate", ["linear"], ["zoom"], NAME_ZOOM, ["literal", [0, 1.7]], 22, ["literal", [0, 2.3]]];
// How far a tap reaches around a marker, on top of the marker's own size. The library's 44 made most
// taps between machines pick one of them instead of closing the bubble.
const HITBOX = { width: 24, height: 24 };
// Machines that don't match a search are faded.
const OPACITY = ["case", ["==", ["get", "dim"], true], 0.25, 1] as const;
// The overview of all levels is quiet: gray, see-through floors on top of each other, with gray dots.
const OVERVIEW_DOT = "#929D97";
const OVERVIEW_OPACITY = ["case", ["==", ["get", "dim"], true], 0.15, 0.55] as const;
const badge = {
  iconImage: ["get", "badge"],
  iconAllowOverlap: true,
  iconPadding: 0, // the picture has a margin of its own; more would push names away
  iconOpacity: OPACITY,
} as const satisfies SymbolLayerStyle;

interface Props {
  /** Every machine with its floor and spot, from `placeEquipment`. */
  placed: Placed[];
  floorId: string;
  /** Gray overview of the machines on every level. */
  showAllFloors?: boolean;
  insets: ViewInsets;
  /** The map's own height; 0 until it's measured. */
  height: number;
  /** The most the card of a selected machine's bubble may take of it. */
  bubbleMaxHeight: number;
  /** Tilted view with shaded rooms; off is the flat map. */
  is3d: boolean;
  /** Off hides every machine to show the bare floor. */
  showMachines: boolean;
  matchingEquipmentIds?: Set<number>;
  highlightedEquipmentId?: number | null;
  onSelectEquipment: (machine: MachineDto) => void;
  /** The bubble's X, or a tap on the map away from any machine. */
  onCloseSelection: () => void;
  /** The bubble's View equipment. */
  onViewEquipment: (machine: MachineDto) => void;
}

export default function IndoorMap(p: Props) {
  const { is3d, showMachines, showAllFloors = false, bubbleMaxHeight } = p;
  const viewKey = showAllFloors ? "all" : p.floorId;
  const equipment = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: "FeatureCollection",
      features: p.placed.map(({ machine, at, floorId }) => {
        const kind = equipmentKind(machine.name);
        const broken = isOutOfOrder(machine.status);
        return {
          type: "Feature",
          geometry: { type: "Point", coordinates: toLngLat(at) },
          properties: {
            id: machine.id,
            floor_id: floorId,
            label: machine.name.replace(/ #\d+$/, ""),
            badge: `badge-${broken ? "wrench" : kind}`,
            color: broken ? OUT_OF_ORDER_COLOR : kindColor(kind),
            dim:
              !!p.matchingEquipmentIds &&
              !p.matchingEquipmentIds.has(machine.id),
            selected: machine.id === p.highlightedEquipmentId,
          },
        };
      }),
    }),
    [p.placed, p.matchingEquipmentIds, p.highlightedEquipmentId],
  );
  // Camera props are compared by identity, so keep them stable across live status updates.
  // Only a machine that's shown: a re-layout can move the selection to another floor.
  const shown = (e: Placed) => showAllFloors || e.floorId === p.floorId;
  const selected = p.placed.find((e) => e.machine.id === p.highlightedEquipmentId && shown(e));
  const [sx, sy] = selected?.at ?? [undefined, undefined];
  const view = showAllFloors
    ? INDOOR_OVERVIEW
    : (INDOOR_FLOORS.find((f) => f.id === p.floorId) ?? LEVEL_1).view;
  const { width, height } = useWindowDimensions();
  // A floor opens at the old north-up zoom (its longer side across the screen), and that's as far
  // out as members can zoom on it.
  const minZoom = zoomToFit(view.side, width - 2 * EDGE);
  const mapHeight = p.height || height; // not measured yet
  // Mapbox keeps the whole screen inside maxBounds, measured as if the map were flat and north-up.
  // A square as tall as the screen at the opening zoom (plus a tenth) holds the opening view at any
  // rotation, and zooming all the way out always comes back to it, so members can't wander off.
  const limit = useMemo(
    () => squareAround(view.centre, (1.1 * Math.max(width, height) * view.side) / (width - 2 * EDGE)),
    [view, width, height],
  );
  const { top, bottom } = p.insets;
  // Each floor's view (and the overview's) as the member's own pans, pinches and double taps left it
  // (fits and focus don't count until a bubble is closed), so coming back to a floor shows what they
  // were looking at; a floor they never moved opens fitted. Saving doesn't re-render: the stop reads it
  // when the floor, focus, 3D or the insets change.
  const left = useRef<Record<string, Spot>>({});
  // The view right now, whoever moved it.
  const now = useRef<Spot | null>(null);
  // Only members turn the map, so this changes with their gestures alone.
  const heading = useRef(START.heading);
  // The floor a gesture started on, until the map is at rest: a fling still gliding when a floor
  // button is tapped belongs to the floor it started on.
  const moving = useRef<string | null>(null);
  // Every stop is a centre and a zoom without padding. A bounds fit would leave its padding on the map
  // (differently on Android and iOS), and the next stop would land somewhere else.
  const stop = useMemo(() => {
    const back = left.current[viewKey];
    if (back && sx === undefined)
      return {
        centerCoordinate: back.center,
        zoomLevel: back.zoom,
        pitch: !is3d ? 0 : back.pitch > 1 ? back.pitch : PITCH_3D, // a view left in 2D is flat, or nearly
        padding: NO_PADDING,
      };
    const pitch = is3d ? PITCH_3D : 0;
    const show = (at: [number, number], y: number, zoom: number) => ({
      centerCoordinate: toLngLat(
        centreShowing(at, y, { height: mapHeight, zoom, pitch, heading: heading.current }),
      ),
      zoomLevel: zoom,
      pitch,
      padding: NO_PADDING,
    });
    // A machine goes where its bubble just fits under the top panel; a floor in the middle of what the
    // panels leave free.
    return sx === undefined || sy === undefined
      ? show(view.centre, (top + mapHeight - bottom) / 2, minZoom)
      : show([sx, sy], top + 8 + bubbleMaxHeight + BUBBLE_GAP, FOCUS_ZOOM);
  }, [sx, sy, top, bottom, bubbleMaxHeight, mapHeight, minZoom, viewKey, view, is3d]);
  // Closing keeps the view where it is: it becomes this floor's own.
  const close = () => {
    if (selected && now.current) left.current[viewKey] = now.current;
    p.onCloseSelection();
  };
  const onFloor = showAllFloors
    ? (["has", "floor_id"] as const)
    : (["==", ["get", "floor_id"], p.floorId] as const);
  const rooms = ["all", ["==", ["get", "type"], "room"], onFloor] as const;
  const closedRooms = [
    "all",
    rooms,
    ["match", ["get", "class"], OPEN_CLASSES, false, true],
  ] as const;
  const floor = showAllFloors
    ? (["==", ["get", "type"], "floor"] as const)
    : (["==", ["get", "id"], p.floorId] as const);
  const others = ["all", onFloor, ["!=", ["get", "selected"], true]] as const;
  const dotOpacity = showAllFloors ? OVERVIEW_OPACITY : OPACITY;
  return (
    <MapView
      style={StyleSheet.absoluteFill}
      styleURL="mapbox://styles/mapbox/standard"
      pitchEnabled={is3d}
      scaleBarEnabled={false}
      logoPosition={{ bottom: bottom + 8, left: 8 }}
      attributionPosition={{ bottom: bottom + 8, right: 8 }}
      // Not called for a tap that hits a machine or the bubble.
      onPress={() => {
        if (p.highlightedEquipmentId != null) close();
      }}
      onMapIdle={() => {
        moving.current = null;
      }}
    >
      <StyleImport
        id="basemap"
        existing
        config={{ show3dObjects: false, showPointOfInterestLabels: false }}
      />
      {/* User interaction covers a gesture and the fling or zoom animation it starts (Android's
          double-tap zoom isn't a gesture to MapView's own camera events). */}
      <CameraGestureObserver
        onCameraChanged={({ nativeEvent: { properties } }) => {
          const { center, zoom, pitch } = properties;
          now.current = { center, zoom, pitch };
          if (!properties.isUserInteraction) {
            moving.current = null;
            return;
          }
          heading.current = properties.heading;
          moving.current ??= viewKey;
          left.current[moving.current] = now.current;
        }}
      />
      <Images images={BADGES} />
      <Camera
        {...stop}
        defaultSettings={START}
        animationDuration={500}
        minZoomLevel={minZoom}
        maxZoomLevel={22}
        maxBounds={limit}
      />
      <ShapeSource id="indoor" shape={INDOOR_GEOJSON}>
        <FillLayer
          id="indoor-floor"
          filter={floor}
          style={{ fillColor: showAllFloors ? "#DDE2DF" : "#F7F8F7", fillOpacity: showAllFloors ? 0.3 : 1 }}
        />
        <FillLayer
          id="indoor-rooms"
          filter={rooms}
          style={{ fillColor: showAllFloors ? "#C8D0CB" : ROOM_COLOR, fillOpacity: showAllFloors ? 0.16 : 1 }}
        />
        {/* Closed rooms are shaded in 3D instead of walled in: walls cluttered the tilted view.
            Opacity, not unmounting, so the layer keeps its place under the outlines. */}
        <FillLayer
          id="indoor-shade"
          filter={closedRooms}
          style={{ fillColor: "#16382A", fillOpacity: is3d && !showAllFloors ? 0.12 : 0 }}
        />
        <LineLayer
          id="indoor-outlines"
          filter={["any", floor, rooms] as const}
          style={{ lineColor: "#B8C4BD", lineWidth: 1, lineOpacity: showAllFloors ? 0.35 : 1 }}
        />
        <SymbolLayer
          id="indoor-labels"
          filter={rooms}
          minZoomLevel={17}
          style={{
            textField: ["get", "name"] as const,
            textSize: 12,
            textOpacity: showAllFloors ? 0 : 1,
            textColor: "#4F6158",
            textHaloColor: "#FFFFFF",
            textHaloWidth: 1,
          }}
        />
      </ShapeSource>
      {showMachines && (
        <ShapeSource
          id="equipment"
          shape={equipment}
          hitbox={HITBOX}
          onPress={({ features, coordinates: { longitude, latitude } }) => {
            // A fingertip covers several machines in a tight row: take the one nearest its middle.
            const ids = new Set(features.map((f) => f.properties?.id));
            const shrink = Math.cos((latitude * Math.PI) / 180);
            const distance = ({ at }: Placed) => {
              const [lng, lat] = toLngLat(at);
              return Math.hypot((lng - longitude) * shrink, lat - latitude);
            };
            const [nearest] = p.placed
              .filter((e) => shown(e) && ids.has(e.machine.id))
              .sort((a, b) => distance(a) - distance(b));
            if (nearest) p.onSelectEquipment(nearest.machine);
          }}
        >
          {/* The overview keeps the dots at any zoom and never gets to the badges and names. Those stay
              mounted, so the layers keep their order. */}
          <CircleLayer
            id="equipment-dots"
            filter={others}
            maxZoomLevel={showAllFloors ? NEVER : BADGE_ZOOM}
            style={{
              circleColor: showAllFloors ? OVERVIEW_DOT : (["get", "color"] as const),
              circleRadius: DOT_RADIUS,
              circleOpacity: dotOpacity,
              circleStrokeColor: "#FFFFFF",
              circleStrokeOpacity: dotOpacity,
              circleStrokeWidth: 1,
            }}
          />
          {/* Under the badges, so names are placed after them and drop out where one is in the way. */}
          <SymbolLayer
            id="equipment-names"
            filter={["all", others, ["==", ["get", "dim"], false]] as const}
            minZoomLevel={showAllFloors ? NEVER : NAME_ZOOM}
            style={{
              textField: ["get", "label"] as const,
              textSize: 11,
              textMaxWidth: 7,
              textAnchor: "top",
              textOffset: NAME_OFFSET,
              textColor: "#1D3828",
              textHaloColor: "#FFFFFF",
              textHaloWidth: 1.5,
            }}
          />
          <SymbolLayer
            id="equipment-badges"
            filter={others}
            minZoomLevel={showAllFloors ? NEVER : BADGE_ZOOM}
            style={{ ...badge, iconSize: BADGE_SIZE }}
          />
          {/* The selected machine is a badge at any zoom, on top of the rest. */}
          <SymbolLayer
            id="equipment-selected"
            filter={["all", onFloor, ["==", ["get", "selected"], true]] as const}
            style={{ ...badge, iconSize: SELECTED_SIZE }}
          />
        </ShapeSource>
      )}
      {selected && (
        <MarkerView
          key={selected.machine.id}
          coordinate={toLngLat(selected.at)}
          anchor={BUBBLE_ANCHOR}
          allowOverlap
          pointerEvents="box-none"
        >
          <MachineBubble
            machine={selected.machine}
            width={Math.min(width - 2 * EDGE, 360)}
            maxHeight={bubbleMaxHeight}
            badgeRadius={SELECTED_RADIUS}
            onClose={close}
            onView={() => p.onViewEquipment(selected.machine)}
          />
        </MarkerView>
      )}
    </MapView>
  );
}
