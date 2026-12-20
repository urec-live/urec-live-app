import { GLView, type ExpoWebGLRenderingContext } from "expo-gl";
import { useEffect, useRef } from "react";
import { StyleSheet } from "react-native";

import { bodyDrawRanges, bodyIndices, bodyVertices } from "./body-mesh";
import { workoutColors } from "./palette";

const vertexSource = `
attribute vec3 position;
attribute vec3 normal;
attribute float tone;
uniform vec2 rotation;
uniform vec2 scale;
varying vec3 surfaceNormal;
varying float surfaceTone;
vec3 rotate(vec3 p) {
  return vec3(dot(p.xz, rotation), p.y, dot(p.xz, vec2(-rotation.y, rotation.x)));
}
void main() {
  vec3 p = rotate(position);
  gl_Position = vec4(p.x * scale.x, (126.5 - p.y) * scale.y, -p.z / 64.0, 1.0);
  surfaceNormal = rotate(normal);
  surfaceTone = tone;
}`;

const fragmentSource = `
precision highp float;
uniform vec3 material;
varying vec3 surfaceNormal;
varying float surfaceTone;
void main() {
  vec3 n = normalize(surfaceNormal);
  vec3 light = normalize(vec3(-0.52, -0.60, 0.70));
  float diffuse = max(0.0, dot(n, light));
  float rim = pow(1.0 - clamp(n.z, 0.0, 1.0), 3.0);
  float shade = 0.62 + 0.38 * diffuse + 0.05 * rim + surfaceTone;
  gl_FragColor = vec4(material * shade, 1.0);
}`;

function rgb(hex: string): [number, number, number] {
  const value = parseInt(hex.slice(1), 16);
  return [(value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}

function createRenderer(gl: ExpoWebGLRenderingContext) {
  const program = gl.createProgram()!;
  for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? "Mannequin shader failed");
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? "Mannequin program failed");
  gl.useProgram(program);
  const vertices = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
  gl.bufferData(gl.ARRAY_BUFFER, bodyVertices, gl.STATIC_DRAW);
  const indices = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, bodyIndices, gl.STATIC_DRAW);
  for (const [name, size, offset] of [["position", 3, 0], ["normal", 3, 12], ["tone", 1, 24]] as const) {
    const attribute = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(attribute);
    gl.vertexAttribPointer(attribute, size, gl.FLOAT, false, 28, offset);
  }
  const rotation = gl.getUniformLocation(program, "rotation");
  const scale = gl.getUniformLocation(program, "scale");
  const material = gl.getUniformLocation(program, "material");
  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(...rgb(workoutColors.canvas), 1);
  return {
    draw(degrees: number, colors: string[]) {
      const { drawingBufferWidth: width, drawingBufferHeight: height } = gl;
      const units = Math.min(width / 108, height / 253);
      gl.viewport(0, 0, width, height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform2f(scale, 2 * units / width, 2 * units / height);
      const radians = degrees * Math.PI / 180;
      gl.uniform2f(rotation, Math.cos(radians), Math.sin(radians));
      bodyDrawRanges.forEach(({ count, byteOffset }, i) => {
        gl.uniform3f(material, ...rgb(colors[i]));
        gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, byteOffset);
      });
      gl.endFrameEXP();
    },
    dispose() {
      gl.deleteBuffer(vertices);
      gl.deleteBuffer(indices);
      gl.deleteProgram(program);
    },
  };
}

export function MannequinGL(props: { degrees: number; colors: string[] }) {
  const renderer = useRef<ReturnType<typeof createRenderer> | null>(null);
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
    renderer.current?.draw(props.degrees, props.colors);
  }, [props]);
  useEffect(() => () => { renderer.current?.dispose(); renderer.current = null; }, []);
  return <GLView style={StyleSheet.absoluteFill} onContextCreate={gl => {
    renderer.current?.dispose();
    renderer.current = createRenderer(gl);
    renderer.current.draw(latest.current.degrees, latest.current.colors);
  }} />;
}
