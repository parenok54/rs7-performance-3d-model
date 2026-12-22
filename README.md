<div align="center">

# RS 7

### Walk around it. Climb in. Drive it into the night.

An Audi RS 7 Mansory you can take apart in the browser,<br>and a snowbound mountain pass waiting behind the driver's door.

**[▶ &nbsp;Enter the studio](https://parenok54.github.io/rs7-performance-3d-model/)** &nbsp;&nbsp;·&nbsp;&nbsp; **[❄ &nbsp;Night drive](https://parenok54.github.io/rs7-performance-3d-model/night-drive/)**

<a href="https://parenok54.github.io/rs7-performance-3d-model/?part=overview">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="images/night-hazards.jpg">
    <img src="images/night-drive.webp" width="100%" alt="The camera circles a white RS 7 in a dark studio, slips through the open driver's door and settles behind the wheel. The lights go out, the engine starts, and the car drives off along a snowy road at night.">
  </picture>
</a>

<sub>ONE TAB &nbsp; / &nbsp; NO INSTALL &nbsp; / &nbsp; SIX CHAPTERS &nbsp; / &nbsp; ONE COLD ROAD</sub>

</div>

<br>

## From the studio to the pass

Scroll to **06 Overview** and press **Night drive**. The driver's door opens, the camera takes the seat and the studio goes dark. Press **Engine Start**: the needles sweep, the V8 catches, the headlights find the snow.

<table>
<tr>
<td width="50%" valign="top"><img src="images/night-door.jpg" width="100%" alt="View through the open driver's door towards the steering wheel"><br><br><strong>01 &nbsp; Take the seat</strong><br>The studio and the game share one cabin, so the cut between them hides in the dark.</td>
<td width="50%" valign="top"><img src="images/night-cabin.jpg" width="100%" alt="Driver's view at night with lit instruments, projected speed and snow in the headlights"><br><br><strong>02 &nbsp; Wake the car</strong><br>Live instruments, a projected speed readout, backlit switches, and mirrors that show the road behind.</td>
</tr>
<tr>
<td width="50%" valign="top"><img src="images/night-storm.jpg" width="100%" alt="The car bursts through a snowdrift under a street lamp in a blizzard"><br><br><strong>03 &nbsp; Break the snow</strong><br>Tyres leave tracks. Banks dent, crumble and open up where you went through. Marker posts fall over.</td>
<td width="50%" valign="top"><img src="images/night-hazards.jpg" width="100%" alt="Rear three-quarter view with amber hazard lights glowing on the snow"><br><br><strong>04 &nbsp; Read the road</strong><br>Snowfall, blizzards, drifts and dead street lamps. Grip fades with every kilometre until only ice is left.</td>
</tr>
</table>

| Night drive | Key |
| --- | --- |
| Gas and brake | <kbd>W</kbd> &nbsp; <kbd>S</kbd> |
| Steer | <kbd>A</kbd> &nbsp; <kbd>D</kbd> |
| Handbrake | <kbd>Space</kbd> |
| Camera · Wipers · Hazards | <kbd>C</kbd> &nbsp; <kbd>E</kbd> &nbsp; <kbd>Z</kbd> |
| Music · Restart · Pause | <kbd>O</kbd> &nbsp; <kbd>R</kbd> &nbsp; <kbd>Esc</kbd> |

Drag to look around the cabin. The hazard button on the console works too. **The climb** is 2.5 km against the clock, **Endless** goes on for as long as you like. Every road has a six-character code: share it and a friend gets the same corners and the same weather. English and Russian are in the menu.

<br>

## In the studio

<table>
<tr>
<td width="50%" valign="top"><a href="https://parenok54.github.io/rs7-performance-3d-model/?part=overview"><img src="images/mansory-doors.jpg" width="100%" alt="Open front and rear doors revealing black stitched seats and matching door trim"></a><br><br><strong><a href="https://parenok54.github.io/rs7-performance-3d-model/?part=overview">Overview ↗</a></strong><br>Turn the car with a drag. Tap a door, the hood or the tailgate, and watch the light strip rise with the lid.</td>
<td width="50%" valign="top"><a href="https://parenok54.github.io/rs7-performance-3d-model/?part=drive"><img src="images/mansory-cockpit.jpg" width="100%" alt="Driver's view of the steering wheel, live instrument cluster and centre console"></a><br><br><strong><a href="https://parenok54.github.io/rs7-performance-3d-model/?part=drive">Studio Drive ↗</a></strong><br>Hold the throttle, follow the tachometer through a shift, then lift off and listen to the exhaust change.</td>
</tr>
</table>

| Also worth a look | What to try |
| --- | --- |
| [X-ray & Parts 360°](https://parenok54.github.io/rs7-performance-3d-model/?part=xray) | Select **Engine** for the V8 or **Parts 360°** to rotate individual components. The lower engine block is simplified. The transmission and suspension are illustrative. |
| [Rear lights](https://parenok54.github.io/rs7-performance-3d-model/?part=rear) | Compare nine modes, from the welcome sweep to brake lights and hazards. Switch between the full rear and either lens. |
| [Explore parts](https://parenok54.github.io/rs7-performance-3d-model/) | Choose **Headlight** to compare DRL, beam and signal. In **Body**, open the hood and tailgate together. Try steering the front wheel or extending the spoiler. |

<details>
<summary><strong>Studio Drive: the cockpit on a stand</strong></summary>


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

</details>

<details>
<summary><strong>Run locally &amp; tune performance</strong></summary>

```bash
git clone https://github.com/parenok54/rs7-performance-3d-model.git
cd rs7-performance-3d-model
python -m http.server 8000 --bind 127.0.0.1
```

Open the [studio](http://127.0.0.1:8000/), [Studio Drive](http://127.0.0.1:8000/?part=drive) or [Night drive](http://127.0.0.1:8000/night-drive/). The ready-to-use models are included. Three.js loads from a CDN: r128 for the studio, r170 for Night drive.

The Mansory model is **68.3 MiB** on both desktop and mobile. Mobile skips desktop post-processing. Start with **Auto** for adaptive rendering or choose **Eco** in Menu → Graphics. Desktop effects include SMAA, optional MSAA on compatible hardware and adjustable resolution.

Night drive adds about **15 MB**. It downloads quietly while you look around Overview, and the studio scene leaves graphics memory before the game starts. Press <kbd>F</kbd> while driving for a frame counter. If frames run long, the game lowers its own resolution.

| Source | Role |
| --- | --- |
| [index.html](index.html) · [studio.js](mansory/studio.js) | Main scene, camera, lighting and quality settings |
| [overview.js](mansory/overview.js) · [inspect.js](mansory/inspect.js) | Door hinges, orbit controls and part inspection |
| [drive.js](mansory/drive.js) · [exhaust.js](mansory/exhaust.js) | Instruments, automatic shifts and Web Audio sample blending |
| [desktop-fx.js](mansory/desktop-fx.js) | Desktop post-processing and anti-aliasing |
| [night-drive.js](mansory/night-drive.js) | Camera move into the seat and the handover to the game |
| [night-drive/](night-drive/) | The game: [physics](night-drive/physics.js), [road and events](night-drive/track.js), [snow and scenery](night-drive/world.js), [light and image](night-drive/post.js), [sound](night-drive/sound.js) |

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
- **Night drive** uses simplified versions of the body, wheels and cabin listed above and 20 of the Milltek samples, under the same terms, plus the studio's own starter and idle recordings. Road, snow, trees and weather are generated in code. The idea of a night rally in the snow was inspired by [Severny Les](https://imperatoranton.github.io/severny-les/minus-34.html) by imperatoranton.
- **Studio lighting** · [Studio Small 08](https://polyhaven.com/a/studio_small_08) by Sergej Majboroda, CC0. Resampled with adjusted exposure.
- **Software and type** · [Three.js](studio/vendor/THREE-LICENSE.txt) · [SMAA](studio/vendor/SMAA-LICENSE.txt) · [Montserrat](studio/OFL.txt)
- **Specifications and engine simulation** · [Audi MediaCenter](https://www.audi-mediacenter.com/en/rs-7-sportback-38/technical-data) and [factory technical data](https://uploads.audi-mediacenter.com/system/production/car_motorizations/1371/file_en/7aec02a9f1cabe15f8d39f349a157b591647bf7e/eTD-Audi-RS7-Sportback-Performance-463kW_240613.pdf). The X-ray components are simplified representations.

</details>

---

<sub>Unofficial fan project. No affiliation with AUDI AG. Audi, RS 7, quattro and tiptronic are trademarks of AUDI AG.</sub>
