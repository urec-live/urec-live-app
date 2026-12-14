import Mapbox, {
  Camera,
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
import React, { useMemo } from "react";
import { StyleSheet } from "react-native";
import { markerColor } from "@/components/EquipmentMarker";
import {
  INDOOR_FLOORS,
  INDOOR_GEOJSON,
  OPEN_CLASSES,
  polygon,
  toLngLat,
  VENUE_BOUNDS,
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
// At z17 the whole building still fits a small phone with the search panel open.
const MIN_ZOOM = 17;
// A floor fit shows some street around the floor: 1.3x its bounds is about the zoom the north-up map
// had before its long side stood upright. Built once, so the camera's bounds keep their identity.
const VIEW_SCALE = 1.3;
const FLOOR_VIEWS = Object.fromEntries(
  INDOOR_FLOORS.map(({ id, bounds: { sw, ne } }) => {
    const dx = ((ne[0] - sw[0]) * (VIEW_SCALE - 1)) / 2;
    const dy = ((ne[1] - sw[1]) * (VIEW_SCALE - 1)) / 2;
    return [id, { sw: [sw[0] - dx, sw[1] - dy], ne: [ne[0] + dx, ne[1] + dy] }];
  }),
);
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
  const { is3d, showMachines } = p;
  const equipment = useMemo<GeoJSON.FeatureCollection>(
    () => ({
      type: "FeatureCollection",
      // Each machine is a point (2D dot, 3D floor ring) and a footprint polygon (3D box).
      features: p.placed.flatMap(({ machine, at, floorId }) => {
        const properties = {
          id: machine.id,
          floor_id: floorId,
          color: markerColor(machine.status),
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
    [p.placed, p.matchingEquipmentIds, p.highlightedEquipmentId],
  );
  // Camera props are compared by identity, so keep them stable across live status updates.
  // Focus is a bounds fit too: on Android a bounds fit keeps the map's current padding and adds its
  // own, so a padded centre/zoom stop in between would double the insets on the next fit.
  // Only a machine on the shown floor: a re-layout can move the selection to another floor.
  const [sx, sy] = p.placed.find(
    (e) => e.machine.id === p.highlightedEquipmentId && e.floorId === p.floorId,
  )?.at ?? [undefined, undefined];
  const floorBounds = FLOOR_VIEWS[p.floorId] ?? VENUE_BOUNDS;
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
  const onFloor = ["==", ["get", "floor_id"], p.floorId] as const;
  const rooms = ["all", ["==", ["get", "type"], "room"], onFloor] as const;
  const closedRooms = [
    "all",
    rooms,
    ["match", ["get", "class"], OPEN_CLASSES, false, true],
  ] as const;
  const floor = ["==", ["get", "id"], p.floorId] as const;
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
    >
      <StyleImport
        id="basemap"
        existing
        config={{ show3dObjects: false, showPointOfInterestLabels: false }}
      />
      <Camera
        bounds={focus ?? floorBounds}
        padding={padding}
        defaultSettings={START}
        pitch={is3d ? PITCH_3D : 0}
        animationDuration={500}
        minZoomLevel={MIN_ZOOM}
        maxZoomLevel={22}
        // Mapbox keeps the camera's centre inside these, so the building never leaves the view.
        maxBounds={VENUE_BOUNDS}
      />
      <ShapeSource id="indoor" shape={INDOOR_GEOJSON}>
        <FillLayer
          id="indoor-floor"
          filter={floor}
          style={{ fillColor: "#F7F8F7" }}
        />
        <FillLayer
          id="indoor-rooms"
          filter={rooms}
          style={{ fillColor: ROOM_COLOR }}
        />
        {/* Closed rooms are shaded in 3D instead of walled in: walls cluttered the tilted view.
            Opacity, not unmounting, so the layer keeps its place under the outlines. */}
        <FillLayer
          id="indoor-shade"
          filter={closedRooms}
          style={{ fillColor: "#16382A", fillOpacity: is3d ? 0.12 : 0 }}
        />
        <LineLayer
          id="indoor-outlines"
          filter={["any", floor, rooms] as const}
          style={{ lineColor: "#B8C4BD", lineWidth: 1 }}
        />
        <SymbolLayer
          id="indoor-labels"
          filter={rooms}
          minZoomLevel={17}
          style={{
            textField: ["get", "name"] as const,
            textSize: 12,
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
                    fillExtrusionOpacity: dim ? 0.3 : 1,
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
                  0.25,
                  1,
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
