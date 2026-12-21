<div align="center">

# Audi RS 7 Mansory

**[▶ Main Demo](https://parenok54.github.io/rs7-performance-3d-model/)** &nbsp; · &nbsp; **[Drive](https://parenok54.github.io/rs7-performance-3d-model/?part=drive)** &nbsp; · &nbsp; **[X-ray](https://parenok54.github.io/rs7-performance-3d-model/?part=xray)** &nbsp; · &nbsp; **[Rear lights](https://parenok54.github.io/rs7-performance-3d-model/?part=rear)**

<a href="https://parenok54.github.io/rs7-performance-3d-model/">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="images/mansory-cover.jpg">
    <img src="images/mansory-orbit.gif" width="100%" alt="Camera orbit from the front grille to the rear of a white Audi RS 7 Mansory in the dark studio">
  </picture>
</a>

<sub>INTERACTIVE 3D STUDIO &nbsp; / &nbsp; 06 CHAPTERS &nbsp; / &nbsp; [STILL IMAGE](images/mansory-cover.jpg)</sub>

</div>

Follow the headlight sequence into a six-chapter tour of the RS 7. Scroll to **06 Overview**, drag to orbit the car, then tap a door, the hood or the tailgate. Watch the rear light strip rise with the lid.

<table>
<tr>
<td width="50%" valign="top"><a href="https://parenok54.github.io/rs7-performance-3d-model/?part=drive"><img src="images/mansory-cockpit.jpg" width="100%" alt="Driver’s view of the steering wheel, live instrument cluster and centre console"></a><br><br><strong><a href="https://parenok54.github.io/rs7-performance-3d-model/?part=drive">01 &nbsp; Drive ↗</a></strong><br>Hold the throttle and watch the tachometer climb through a shift. Lift off to hear the exhaust change as the car coasts.</td>
<td width="50%" valign="top"><a href="https://parenok54.github.io/rs7-performance-3d-model/"><img src="images/mansory-doors.jpg" width="100%" alt="Open front and rear doors revealing black stitched seats and matching door trim"></a><br><br><strong><a href="https://parenok54.github.io/rs7-performance-3d-model/">02 &nbsp; Overview ↗</a></strong><br>Open all four doors to inspect the stitched seats and trim. Choose <strong>Close all</strong> to shut the panels or <strong>Reset view</strong> to return the camera.</td>
</tr>
</table>

## Behind the wheel

Open **[Drive](https://parenok54.github.io/rs7-performance-3d-model/?part=drive)** and select **Sound**. Hold **W** for a few seconds, then release it. Use the exhaust button to compare **Milltek**, **Stock** and the original **Studio** recording at similar revs.

| Control | Keyboard | On screen |
| --- | --- | --- |
| Accelerate / brake | <kbd>W</kbd> &nbsp; <kbd>S</kbd> | Hold Gas or Brake |
| Turn the wheel | <kbd>A</kbd> &nbsp; <kbd>D</kbd> | Hold either arrow |
| Signal left / right | <kbd>Q</kbd> &nbsp; <kbd>E</kbd> | Tap an indicator again to cancel |
| Start or stop the engine | | Engine |
| Look around | Arrow keys | Drag, pinch to zoom |
| Change seats | | Driver, Passenger or Rear seats |

Drive simulates acceleration in a stationary studio. Speed, RPM, gear and the power and torque gauges respond to input. The two centre screens are static. The audio mixer starts at **50%** master volume and remembers your settings.

## Take a closer look

| View | What to try |
| --- | --- |
| [X-ray & Parts 360°](https://parenok54.github.io/rs7-performance-3d-model/?part=xray) | Select **Engine** for the V8 or **Parts 360°** to rotate individual components. The lower engine block is simplified. The transmission and suspension are illustrative. |
| [Rear lights](https://parenok54.github.io/rs7-performance-3d-model/?part=rear) | Compare nine modes, from the welcome sweep to brake lights and hazards. Switch between the full rear and either lens. |
| [Explore parts](https://parenok54.github.io/rs7-performance-3d-model/) | Choose **Headlight** to compare DRL, beam and signal. In **Body**, open the hood and tailgate together. Try steering the front wheel or extending the spoiler. |

<details>
<summary><strong>Run locally &amp; tune performance</strong></summary>

```bash
git clone https://github.com/parenok54/rs7-performance-3d-model.git
cd rs7-performance-3d-model
python -m http.server 8000 --bind 127.0.0.1
```

Open [Main Demo](http://127.0.0.1:8000/) or [Drive](http://127.0.0.1:8000/?part=drive). The ready-to-use models are included. Three.js r128 and GLTFLoader load from a CDN.

The Mansory model is **68.3 MiB** on both desktop and mobile. Mobile skips desktop post-processing. Start with **Auto** for adaptive rendering or choose **Eco** in Menu → Graphics. Desktop effects include SMAA, optional MSAA on compatible hardware and adjustable resolution.

| Source | Role |
| --- | --- |
| [index.html](index.html) · [studio.js](mansory/studio.js) | Main scene, camera, lighting and quality settings |
| [overview.js](mansory/overview.js) · [inspect.js](mansory/inspect.js) | Door hinges, orbit controls and part inspection |
| [drive.js](mansory/drive.js) · [exhaust.js](mansory/exhaust.js) | Instruments, automatic shifts and Web Audio sample blending |
| [desktop-fx.js](mansory/desktop-fx.js) | Desktop post-processing and anti-aliasing |

</details>

<details>
<summary><strong>Other editions &amp; design studies</strong></summary>

[Mansory Test](https://parenok54.github.io/rs7-performance-3d-model/mansory/test.html) · [Original Main](https://parenok54.github.io/rs7-performance-3d-model/index-original.html) · [Test Demo](https://parenok54.github.io/rs7-performance-3d-model/test/) · [Alpha](https://parenok54.github.io/rs7-performance-3d-model/alpha/) · [ABT archive](https://parenok54.github.io/rs7-performance-3d-model/abt/) · [Headlights](https://parenok54.github.io/rs7-performance-3d-model/optics/) · [Rear lighting](https://parenok54.github.io/rs7-performance-3d-model/rear-lights/)

</details>

<details>
<summary><strong>Models, licenses and technical references</strong></summary>

- **Mansory body, lights, engine and exhaust** come from the Audi RS7 C8 [Free] mod by J.mods. The web build uses a conversion of the Mansory configuration and 43 exhaust samples (21 Milltek and 22 Stock). Indicator clicks are synthesized. The source mod has its own usage terms.
- **Wheels and original body** · [Audi RS7](https://sketchfab.com/3d-models/audi-rs7-54001647c1084605aad7525370d93bb8) by [Pisano Industries](https://sketchfab.com/PisanoIndustries), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Simplified, separated into parts, recoloured and animated.
- **Archived front projectors and ABT body** · [RS7-R+ABT](https://sketchfab.com/3d-models/rs7-rabt-ef38e725155f428aa2eb2cc55c1bcf9c) by RADMATTER12, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Internal optics fitted behind the Sportback lenses and animated.
- **Cabin** · [2020 Audi RS7 Sportback](https://sketchfab.com/3d-models/2020-audi-rs7-sportback-61dd9575a8c645558aa912042af0cfc1) by [Ddiaz Design](https://sketchfab.com/ddiaz-design). Interior extracted, compressed and fitted to both bodies with a separate roof lining. The adapted cabin and combined models are licensed under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) for noncommercial use.
- **Studio lighting** · [Studio Small 08](https://polyhaven.com/a/studio_small_08) by Sergej Majboroda, CC0. Resampled with adjusted exposure.
- **Software and type** · [Three.js](studio/vendor/THREE-LICENSE.txt) · [SMAA](studio/vendor/SMAA-LICENSE.txt) · [Montserrat](studio/OFL.txt)
- **Specifications and engine simulation** · [Audi MediaCenter](https://www.audi-mediacenter.com/en/rs-7-sportback-38/technical-data) and [factory technical data](https://uploads.audi-mediacenter.com/system/production/car_motorizations/1371/file_en/7aec02a9f1cabe15f8d39f349a157b591647bf7e/eTD-Audi-RS7-Sportback-Performance-463kW_240613.pdf). The X-ray components are simplified representations.

</details>

---

<sub>Unofficial fan project. No affiliation with AUDI AG. Audi, RS 7, quattro and tiptronic are trademarks of AUDI AG.</sub>
