# Audi RS 7 Sportback performance — 3D fan website

An interactive scroll-driven website built around a 3D model of the Audi RS 7 Sportback performance (C8): rotate the car, take it apart in “X-ray” mode to see the engine, gearbox and suspension, and hear the V8 start up.

| [Main Live Demo](https://parenok54.github.io/rs7-performance-3d-model/) | [Test Demo](https://parenok54.github.io/rs7-performance-3d-model/test/) |
| :---: | :---: |
| RS7-R ABT · 360° Ddiaz Design interior | Original Audi RS 7 Sportback performance |

Choose **Explore cabin** in Overview or below the specifications in the main demo to look around from the driver, passenger and rear seats. Performance figures refer to the factory Audi RS 7.

<p align="center">
  <img src="images/abt-front.png" width="49%" alt="Gloss black RS7-R ABT, mobile model" />
  <img src="images/abt-rear.png" width="49%" alt="Gloss black RS7-R ABT, full model" /><br/>
  <sub>RS7-R ABT · Main Live Demo</sub>
</p>

<details>
<summary>ABT lighting · Projectors and indicators</summary>

| Front projectors | Rear indicator mid-sweep |
| --- | --- |
| ![White running lights and projector lenses](images/abt-headlight.png) | ![Amber indicator below the red light bar](images/abt-indicator.png) |

Select **Indicators** in the Design section to replay the two outward sweeps.
</details>

<details>
<summary>ABT tyre detail · Before and after</summary>

| Before | After |
| --- | --- |
| ![Original front tyre](images/tyre-before.png) | ![Embossed lettering and tread shading](images/tyre-after.png) |

Front wheel shown pulled out for inspection on the mobile model. All four tyres share a procedural rubber texture. The original tread geometry is unchanged.
</details>

<details>
<summary>Original RS 7 · Test Demo</summary>
<p align="center">
  <img src="images/front34.jpg" width="49%" alt="3D model, front three-quarter view" />
  <img src="images/rear34.jpg" width="49%" alt="Rear view with the spoiler raised" />
</p>
<p align="center">
  <img src="images/taillights.jpg" width="60%" alt="Detailed LED tail lights" /><br/>
  <sub>Original RS 7 in the Test Demo — front, rear with the spoiler deployed, LED tail lights.</sub>
</p>

</details>

## Features
- Real-time 3D car rendered in the browser with three.js
- Scroll-driven storytelling: the camera and model animate as you scroll through sections
- “X-ray” mode: body panels separate to reveal the engine, turbos, gearbox, differential and air suspension, with labels
- Active rear spoiler: the painted lip lifts out of a recessed pocket on two pivoting arms and tilts as it rises. Use the spoiler button in Design or watch it deploy automatically in Performance.
- Engine start and idle, with RPM, throttle and gear changes driven by the Performance scene. Recorded ignition, idle and acceleration samples play through Web Audio with a synthesized fallback.
- Interactive 360° viewer and full technical specification table
- Compressed model (Meshopt) for faster loading
- Device-aware quality:
  - **Phones and tablets** load a 6.47 MB ABT body and a 1.38 MB cabin in the main demo, with full-detail painted panels and glass, use soft contact shadows, and cap the WebGL drawing buffer at 1.05 million pixels. Settled views render at up to 30 fps to reduce GPU work.
  - **Desktops and laptops** get the full ABT body (8.11 MB) and cabin (1.38 MB), supersampling on standard-DPI screens, 4096 px soft shadows and smoother procedural parts
  - Render resolution adapts automatically if the frame rate drops below 30 fps on mobile or 45 fps on desktop
  - Force a tier for testing with `?q=low` or `?q=high`
- Works on desktop and mobile, no build step — plain HTML, CSS and JavaScript

## Tech stack
- HTML, CSS, JavaScript
- [three.js](https://threejs.org/) r128 + GLTFLoader
- Meshopt decoder for the compressed model
- Web Audio API for the engine sound
- Hosted on GitHub Pages

## Run locally
```bash
git clone https://github.com/parenok54/rs7-performance-3d-model.git
cd rs7-performance-3d-model
python -m http.server 8000
# open http://localhost:8000
```

## Credits
- Main Live Demo body adapted from [RS7-R+ABT](https://sketchfab.com/3d-models/rs7-rabt-ef38e725155f428aa2eb2cc55c1bcf9c) by RADMATTER12, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Main Live Demo cabin adapted from [2020 Audi RS7 Sportback](https://sketchfab.com/3d-models/2020-audi-rs7-sportback-61dd9575a8c645558aa912042af0cfc1) by [Ddiaz Design](https://sketchfab.com/ddiaz-design). The interior was extracted, compressed and fitted to the ABT body with a separate roof lining for X-ray mode. The adapted cabin and combined ABT model are licensed under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) for noncommercial use.
- Test Demo model: [“Audi RS7”](https://sketchfab.com/3d-models/audi-rs7-54001647c1084605aad7525370d93bb8) by [Pisano Industries](https://sketchfab.com/PisanoIndustries), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The model was simplified, split into parts, recoloured and animated.
- Test Demo front headlights adapted from [“RS7-R+ABT”](https://sketchfab.com/3d-models/rs7-rabt-ef38e725155f428aa2eb2cc55c1bcf9c) by RADMATTER12, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The internal optics were fitted behind the original lenses and connected to the running light and indicator animations.
- Engine audio model uses the tire dimensions and gear ratios in [Audi's RS 7 Sportback performance technical data](https://uploads.audi-mediacenter.com/system/production/car_motorizations/1371/file_en/7aec02a9f1cabe15f8d39f349a157b591647bf7e/eTD-Audi-RS7-Sportback-Performance-463kW_240613.pdf).
- Specifications: official Audi MediaCenter materials.

Unofficial fan project, not affiliated with AUDI AG. Audi, RS 7, quattro and tiptronic are trademarks of AUDI AG.
