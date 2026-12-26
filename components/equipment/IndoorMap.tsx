import Mapbox, {
  Camera,
  CameraGestureObserver,
  CircleLayer,
  CircleLayerStyle,
  FillExtrusionLayer,
  FillLayer,
  FillLayerStyle,
  LineLayer,
  MapView,
  ShapeSource,
  StyleImport,
  SymbolLayer,
} from "@rnmapbox/maps";
import React, { useMemo, useRef } from "react";
import { StyleSheet, useWindowDimensions } from "react-native";
import { equipmentMapColor } from "@/constants/machineStatus";
import {
  INDOOR_FLOORS,
  INDOOR_GEOJSON,
  INDOOR_OVERVIEW,
  LEVEL_1,
  OPEN_CLASSES,
  polygon,
  squareAround,
  toLngLat,
  zoomToFit,
} from "@/constants/indoorVenue";
import type { MachineDto } from "@/services/machineAPI";
import { areaColors, ViewInsets } from "@/utils/equipmentMap";
import { footprint, Placed } from "@/utils/indoorPlacement";

const token = process.env.EXPO_PUBLIC_MAPBOX_TOKEN;
/** Without a token the Equipment tab keeps the SVG floor map. */
export const indoorMapEnabled = !!token;
if (token) {
  void Mapbox.setAccessToken(token);
  Mapbox.setTelemetryEnabled(false);
}

const EDGE = 16;
const PITCH_3D = 50;
const ALL_ZOOMS = { minZoomLevel: 0, maxZoomLevel: 24 }; // rnmapbox types make these required on FillExtrusionLayer
const FOCUS_M = 12; // metres shown around a selected machine
// Members face west walking in, so the map starts turned 90° clockwise from north-up.
// Set once: later fits keep whatever rotation the member gave it.
const START = { heading: 270 };
/** Where the member left a floor's view: its centre and zoom (rotation isn't kept per floor). */
type Spot = { center: number[]; zoom: number };
const ROOM_COLOR = [
  "match",
  ["get", "class"],
  ...Object.entries(areaColors).flat(),
  "wall",
  "#A9B5AE",
  areaColors.room,
] as unknown as FillLayerStyle["fillColor"];
const DOT_RADIUS: CircleLayerStyle["circleRadius"] = [
  "interpolate",
  ["linear"],
  ["zoom"],
  17,
  2,
  19,
  4.5,
  21,
  10,
];

interface Props {
  /** Every machine with its floor and spot, from `placeEquipment`. */
  placed: Placed[];
  floorId: string;
  /** Grey overview of mapped equipment across every level. */
  showAllFloors?: boolean;
  insets: ViewInsets;
  /** Tilted view with shaded rooms and machine boxes; off is the flat map with dots. */
  is3d: boolean;
  /** Off hides every machine to show the bare floor. */
  showMachines: boolean;
  matchingEquipmentIds?: Set<number>;
  highlightedEquipmentId?: number | null;
  onSelectEquipment: (machine: MachineDto) => void;
}

export default function IndoorMap(p: Props) {
  const { is3d, showMachines, showAllFloors = false } = p;
  const viewKey = showAllFloors ? "all" : p.floorId;
  const equipment = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: "FeatureCollection",
      // Each machine is a point (2D dot, 3D floor ring) and a footprint polygon (3D box).
      features: p.placed.flatMap(({ machine, at, floorId }) => {
        const properties = {
          id: machine.id,
          floor_id: floorId,
          color: showAllFloors ? "#929D97" : equipmentMapColor(machine.status),
          dim:
            !!p.matchingEquipmentIds && !p.matchingEquipmentIds.has(machine.id),
          selected: machine.id === p.highlightedEquipmentId,
        };
        return [
          {
            type: "Feature",
            geometry: { type: "Point", coordinates: toLngLat(at) },
            properties,
          },
          { type: "Feature", geometry: polygon(footprint(at)), properties },
        ] as const;
      }),
    }),
    [p.placed, p.matchingEquipmentIds, p.highlightedEquipmentId, showAllFloors],
  );
  // Camera props are compared by identity, so keep them stable across live status updates.
  // Overview can focus any level; a single-level view only focuses its own equipment.
  const [sx, sy] = p.placed.find(
    (e) => e.machine.id === p.highlightedEquipmentId && (showAllFloors || e.floorId === p.floorId),
  )?.at ?? [undefined, undefined];
  const view = showAllFloors ? INDOOR_OVERVIEW : (INDOOR_FLOORS.find((f) => f.id === p.floorId) ?? LEVEL_1).view;
  const { width, height } = useWindowDimensions();
  // A floor opens at the old north-up zoom (its longer side across the screen), and that's as far
  // out as members can zoom on it.
  const minZoom = zoomToFit(view.side, width - 2 * EDGE);
  // Mapbox keeps the whole screen inside maxBounds, measured as if the map were flat and north-up.
  // A square as tall as the screen at the opening zoom (plus a tenth) holds the opening view at any
  // rotation, and zooming all the way out always comes back to it, so members can't wander off.
  const limit = useMemo(
    () => squareAround(view.centre, (1.1 * Math.max(width, height) * view.side) / (width - 2 * EDGE)),
    [view, width, height],
  );
  const focus = useMemo(
    () =>
      sx === undefined || sy === undefined
        ? undefined
        : {
            sw: toLngLat([sx - FOCUS_M, sy + FOCUS_M]),
            ne: toLngLat([sx + FOCUS_M, sy - FOCUS_M]),
          },
    [sx, sy],
  );
  const { top, bottom } = p.insets;
  const padding = useMemo(
    () => ({
      paddingTop: top + EDGE,
      paddingBottom: bottom + EDGE,
      paddingLeft: EDGE,
      paddingRight: EDGE,
    }),
    [top, bottom],
  );
  // Each floor's view as the member's own pans, pinches and double taps left it (fits and focus
  // don't count), so coming back to a floor shows what they were looking at; a floor they never
  // moved opens fitted. Saving doesn't re-render: the stop reads it when the floor, focus, 3D or
  // the insets change.
  const left = useRef<Record<string, Spot>>({});
  // The floor a gesture started on, until the map is at rest: a fling still gliding when a floor
  // button is tapped belongs to the floor it started on.
  const moving = useRef<string | null>(null);
  // The restored stop has no padding: on Android a bounds fit keeps the map's current padding and
  // adds its own, so a padded centre stop would double the insets on the next fit. The saved centre
  // was measured with the map's own padding, so it lands where it was.
  const stop = useMemo(() => {
    const pitch = is3d ? PITCH_3D : 0;
    if (focus) return { bounds: focus, padding, pitch };
    const back = left.current[viewKey];
    return back
      ? { centerCoordinate: back.center, zoomLevel: back.zoom, pitch }
      : { bounds: view.bounds, padding, pitch };
  }, [focus, padding, viewKey, view.bounds, is3d]);
  const onFloor = showAllFloors
    ? ["has", "floor_id"] as const
    : ["==", ["get", "floor_id"], p.floorId] as const;
  const rooms = ["all", ["==", ["get", "type"], "room"], onFloor] as const;
  const closedRooms = [
    "all",
    rooms,
    ["match", ["get", "class"], OPEN_CLASSES, false, true],
  ] as const;
  const floor = showAllFloors
    ? ["==", ["get", "type"], "floor"] as const
    : ["==", ["get", "id"], p.floorId] as const;
  const points = ["all", onFloor, ["==", ["geometry-type"], "Point"]] as const;
  const boxes = ["all", onFloor, ["==", ["geometry-type"], "Polygon"]] as const;
  return (
    <MapView
      style={StyleSheet.absoluteFill}
      styleURL="mapbox://styles/mapbox/standard"
      pitchEnabled={is3d}
      scaleBarEnabled={false}
      logoPosition={{ bottom: bottom + 8, left: 8 }}
      attributionPosition={{ bottom: bottom + 8, right: 8 }}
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
          if (!properties.isUserInteraction) {
            moving.current = null;
            return;
          }
          moving.current ??= viewKey;
          left.current[moving.current] = { center: properties.center, zoom: properties.zoom };
        }}
      />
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
          onPress={(e) => {
            const id = e.features[0]?.properties?.id;
            const machine = p.placed.find((e) => e.machine.id === id)?.machine;
            if (machine) p.onSelectEquipment(machine);
          }}
        >
          {is3d ? (
            <>
              {/* ShapeSource only hands its id to direct children, so layers in this fragment name it.
                  fill-extrusion opacity can't vary per feature, so faded boxes need their own layer. */}
              {([false, true] as const).map((dim) => (
                <FillExtrusionLayer
                  {...ALL_ZOOMS}
                  key={String(dim)}
                  id={dim ? "equipment-boxes-dim" : "equipment-boxes"}
                  sourceID="equipment"
                  filter={
                    ["all", boxes, ["==", ["get", "dim"], dim]] as const
                  }
                  style={{
                    fillExtrusionColor: ["get", "color"] as const,
                    fillExtrusionHeight: [
                      "case",
                      ["==", ["get", "selected"], true],
                      1.8,
                      1,
                    ] as const,
                    fillExtrusionHeightTransition: {
                      duration: 300,
                      delay: 0,
                    },
                    fillExtrusionOpacity: showAllFloors ? (dim ? 0.15 : 0.55) : (dim ? 0.3 : 1),
                  }}
                />
              ))}
              <CircleLayer
                id="equipment-selected"
                sourceID="equipment"
                filter={
                  ["all", points, ["==", ["get", "selected"], true]] as const
                }
                style={{
                  circlePitchAlignment: "map",
                  circleColor: "transparent",
                  circleRadius: DOT_RADIUS,
                  circleStrokeColor: "#16382A",
                  circleStrokeWidth: 3,
                }}
              />
            </>
          ) : (
            <CircleLayer
              id="equipment-dots"
              filter={points}
              style={{
                circleColor: ["get", "color"] as const,
                circleRadius: DOT_RADIUS,
                circleOpacity: [
                  "case",
                  ["==", ["get", "dim"], true],
                  showAllFloors ? 0.15 : 0.25,
                  showAllFloors ? 0.55 : 1,
                ] as const,
                circleStrokeColor: [
                  "case",
                  ["==", ["get", "selected"], true],
                  "#16382A",
                  "#FFFFFF",
                ] as const,
                circleStrokeWidth: [
                  "case",
                  ["==", ["get", "selected"], true],
                  3,
                  1,
                ] as const,
              }}
            />
          )}
        </ShapeSource>
      )}
    </MapView>
  );
}
