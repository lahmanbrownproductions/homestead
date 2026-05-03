import * as THREE from "three";
import type { TimeState } from "../../game/types";

export type WorldLights = {
  group: THREE.Group;
  sync(scene: THREE.Scene, time: TimeState): void;
};

const daySky = new THREE.Color("#172115");
const nightSky = new THREE.Color("#101722");
const dayFog = new THREE.Color("#172115");
const nightFog = new THREE.Color("#111924");
const daySun = new THREE.Color("#fff1c2");
const nightSun = new THREE.Color("#9eb9ff");
const worldCenter = new THREE.Vector3(35.5, 0, 35.5);
const sunriseHour = 5.4;
const sunsetHour = 20.7;
const sunRight = new THREE.Vector3(1, 0, -1).normalize();
const sunLeft = new THREE.Vector3(-1, 0, 1).normalize();

export function createWorldLights(): WorldLights {
  const group = new THREE.Group();

  const hemisphere = new THREE.HemisphereLight("#dce9c6", "#384220", 2.4);
  group.add(hemisphere);

  const sun = new THREE.DirectionalLight("#fff1c2", 3.2);
  sun.position.copy(worldCenter).add(new THREE.Vector3(0, 34, 0));
  sun.target.position.copy(worldCenter);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 96;
  sun.shadow.camera.left = -58;
  sun.shadow.camera.right = 58;
  sun.shadow.camera.top = 58;
  sun.shadow.camera.bottom = -58;
  sun.shadow.bias = -0.00015;
  group.add(sun, sun.target);

  return {
    group,
    sync(scene, time) {
      const daylight = THREE.MathUtils.clamp(time.daylight, 0, 1);
      const visualDaylight = THREE.MathUtils.smoothstep(daylight, 0.08, 1);
      const night = 1 - visualDaylight;
      const weatherDim = time.weather.kind === "clear" ? 0 : time.weather.intensity * (time.weather.kind === "snow" ? 0.22 : 0.34);

      hemisphere.intensity = THREE.MathUtils.lerp(0.95, 2.4, visualDaylight) * (1 - weatherDim * 0.55);
      sun.intensity = THREE.MathUtils.lerp(0.32, 3.2, visualDaylight) * (1 - weatherDim);
      sun.color.copy(nightSun).lerp(daySun, visualDaylight);
      sun.position.copy(calculateSunPosition(time.hour, visualDaylight));
      sun.castShadow = visualDaylight > 0.16;

      const weatherSky = time.weather.kind === "snow" ? new THREE.Color("#bccbd0") : new THREE.Color("#536063");
      const weatherFog = time.weather.kind === "snow" ? new THREE.Color("#d5dee0") : new THREE.Color("#465456");
      const sky = nightSky.clone().lerp(daySky, visualDaylight).lerp(weatherSky, weatherDim);
      const fog = nightFog.clone().lerp(dayFog, visualDaylight).lerp(weatherFog, weatherDim);
      scene.background = sky;

      if (scene.fog instanceof THREE.Fog) {
        scene.fog.color.copy(fog);
        scene.fog.near = THREE.MathUtils.lerp(18, 22, visualDaylight) - weatherDim * 8;
        scene.fog.far = THREE.MathUtils.lerp(42, 54, visualDaylight) - weatherDim * 18;
      }

      group.position.y = night * -0.75;
    },
  };
}

function calculateSunPosition(hour: number, visualDaylight: number): THREE.Vector3 {
  if (visualDaylight <= 0.02) {
    return worldCenter.clone().add(new THREE.Vector3(0, 30, 0));
  }

  const dayProgress = THREE.MathUtils.clamp((hour - sunriseHour) / (sunsetHour - sunriseHour), 0, 1);
  const sideBlend = Math.cos(dayProgress * Math.PI);
  const horizonDirection = sideBlend >= 0 ? sunRight : sunLeft;
  const horizonDistance = Math.abs(sideBlend) * 28;
  const height = 12 + Math.sin(dayProgress * Math.PI) * 28;

  return worldCenter.clone()
    .addScaledVector(horizonDirection, horizonDistance)
    .add(new THREE.Vector3(0, height, 0));
}
