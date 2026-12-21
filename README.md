<div align="center">

<sub>QUATTRO &nbsp; / &nbsp; C8 &nbsp; / &nbsp; INTERACTIVE 3D</sub>

# Audi RS 7 Sportback performance

**[▶ Main Live Demo](https://parenok54.github.io/rs7-performance-3d-model/)** &nbsp; · &nbsp; [Test Demo](https://parenok54.github.io/rs7-performance-3d-model/test/) &nbsp; · &nbsp; [Alpha Demo](https://parenok54.github.io/rs7-performance-3d-model/alpha/) &nbsp; · &nbsp; [ABT archive](https://parenok54.github.io/rs7-performance-3d-model/abt/)

<a href="https://parenok54.github.io/rs7-performance-3d-model/">
  <img src="images/rs7-motion.gif" width="100%" alt="Gloss black RS 7 Sportback in the dark studio, seen from the front three-quarter angle">
</a>
<sub><a href="images/rs7-studio.jpg">View still image</a></sub>

**4.0 TFSI V8** &nbsp; ⟋ &nbsp; **630 hp** &nbsp; ⟋ &nbsp; **850 Nm** &nbsp; ⟋ &nbsp; **0–100 km/h in 3.4 s**

<sub>Factory specifications · Independent fan project by <a href="https://github.com/parenok54">parenok54</a></sub>

</div>

Start with a single headlight. As the LED segments light up, the camera pulls back to reveal the Sportback. Scroll to separate the body panels, follow the drivetrain from the V8 to the rear differential, then take a seat inside.

## 01 &nbsp; Light signatures

<table>
<tr>
<td width="50%"><a href="https://parenok54.github.io/rs7-performance-3d-model/?optic=black"><img src="images/rs7-light-motion.gif" width="100%" alt="Black Crystal projector lenses and running lights"></a></td>
<td width="50%"><a href="https://parenok54.github.io/rs7-performance-3d-model/?part=rear"><img src="images/rs7-rear.jpg" width="100%" alt="Black Crystal Red taillight on the RS 7"></a></td>
</tr>
<tr>
<td><strong>Black Crystal</strong><br>Compare the same headlights in Black Crystal, Ice Blue and Titanium.<br><br><a href="https://parenok54.github.io/rs7-performance-3d-model/optics/">Compare finishes ↗</a></td>
<td><strong>Black Crystal Red</strong><br>Replay the welcome sweep, test the brakes or watch one indicator up close.<br><br><a href="https://parenok54.github.io/rs7-performance-3d-model/?part=rear">Try all nine modes ↗</a></td>
</tr>
</table>

[Rear light design study](https://parenok54.github.io/rs7-performance-3d-model/rear-lights/) · Switch between OEM Red, Black Crystal Red and OLED Performance on the same car.

## 02 &nbsp; Behind the wheel

| Open | Try it |
| --- | --- |
| **Explore parts → Body** | Open the hood and tailgate together, then zoom in on the twin-turbo V8. |
| **Explore parts → Wheel / Spoiler** | Steer and spin the front wheel or adjust the active spoiler by hand. |
| **Menu → Explore cabin** | Look around from the driver, passenger and rear seats. Drag to turn and use + or − to zoom. |
| **Menu → Environment** | Switch from Dark Studio to White Studio, Night City, Sunset or Showroom to see how reflections change across the paint. |
| **Sound mixer** | Balance ignition, idle and acceleration independently, or choose **No sound** at launch. |

## 03 &nbsp; Under the hood

The studio runs in the browser with **Three.js r128**, **WebGL**, **Meshopt** and the **Web Audio API**. The camera follows scroll position. Recorded V8 samples respond to simulated engine speed, load and gear changes.

- **Mobile** loads the lighter body and skips desktop post-processing. [Try the lightweight version](https://parenok54.github.io/rs7-performance-3d-model/?q=low).
- **Desktop** adds SMAA, bloom and shadows on WebGL 2. Ultra adds reflections and lens blur. Auto adjusts quality as the frame rate changes.

<details>
<summary><strong>Run locally and find the source</strong></summary>

```bash
git clone https://github.com/parenok54/rs7-performance-3d-model.git
cd rs7-performance-3d-model
python3 -m http.server 8000
```

Open [localhost:8000](http://localhost:8000/). The browser fetches Three.js and GLTFLoader from a CDN.

| Path | Contents |
| --- | --- |
| [index.html](index.html) · [studio/](studio/) | Main scene, controls, lighting, audio and desktop effects |
| [test/](test/) | Separate staging version for upcoming changes |
| [alpha/](alpha/) | Alpha Demo — Audi ABT RS7-R 2020 by VTX on Sketchfab |
| [optics/](optics/) · [rear-lights/](rear-lights/) | Headlight gallery and interactive rear lighting study |
| [abt/](abt/) | Previous ABT edition and the shared cabin model |

</details>

<details>
<summary><strong>Models, licenses and technical references</strong></summary>

- **Body** · [Audi RS7](https://sketchfab.com/3d-models/audi-rs7-54001647c1084605aad7525370d93bb8) by [Pisano Industries](https://sketchfab.com/PisanoIndustries), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Simplified, separated into parts, recoloured and animated.
- **Front projectors and archived ABT body** · [RS7-R+ABT](https://sketchfab.com/3d-models/rs7-rabt-ef38e725155f428aa2eb2cc55c1bcf9c) by RADMATTER12, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Internal optics fitted behind the Sportback lenses and animated.
- **Cabin** · [2020 Audi RS7 Sportback](https://sketchfab.com/3d-models/2020-audi-rs7-sportback-61dd9575a8c645558aa912042af0cfc1) by [Ddiaz Design](https://sketchfab.com/ddiaz-design). Interior extracted, compressed and fitted to both bodies with a separate roof lining. The adapted cabin and combined models are licensed under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) for noncommercial use.
- **Studio lighting** · [Studio Small 08](https://polyhaven.com/a/studio_small_08) by Sergej Majboroda, CC0. Resampled with adjusted exposure.
- **Software and type** · [Three.js](studio/vendor/THREE-LICENSE.txt) · [SMAA](studio/vendor/SMAA-LICENSE.txt) · [Montserrat](studio/OFL.txt)
- **Specifications and engine simulation** · [Audi MediaCenter](https://www.audi-mediacenter.com/en/rs-7-sportback-38/technical-data) and [factory technical data](https://uploads.audi-mediacenter.com/system/production/car_motorizations/1371/file_en/7aec02a9f1cabe15f8d39f349a157b591647bf7e/eTD-Audi-RS7-Sportback-Performance-463kW_240613.pdf). The X-ray components are simplified representations.

</details>

---

<sub>Unofficial fan project. No affiliation with AUDI AG. Audi, RS 7, quattro and tiptronic are trademarks of AUDI AG.</sub>
