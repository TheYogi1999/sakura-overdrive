# Garage & vehicle modularity — v53

- Factory lamps and exhaust remain installed. New vehicles have no factory-added
  tuning wing, bodykit, front lip or rear lip. Existing purchased configurations
  remain unchanged.
- High-detail models author detachable bodykit, optics, exhaust and aero modules.
  Their independent index/vertex ranges are composed into one GPU body mesh:
  one draw per body/pass, common deformation, common paint atlas. Far traffic
  retains simplified geometry and compatible wheel dimensions.
- The 14 vehicle fit profiles set different arch, skirt, bumper and width
  parameters for the 15 bodykit choices. They use the actual vehicle shell
  as the mounting surface, not a generic box applied to every car.
- 17 wing choices (including none), 6 rear lower-lip/diffuser choices (including
  none), front/rear wheel diameter, eight brake colour choices on each axle.
  Old common wheel diameter migrates to both axles.
- Gallery/garage category tiles, live previews, original gamepad focus system.
- Studio fixtures, wall washers, overhead softboxes, static furniture shadows,
  a separate vehicle shadow region, contact shading, wall texture and task lighting.
- Existing loop plus original synthesized non-musical workshop Foley (remote
  ratchet, compressed air, metal contacts) and quiet installation/UI feedback.
  All cues respect sound setting, visibility, scene and voice budget.

Verification: garage-modules53.cjs covers the 14 models and legacy save
migration; lights-suv-freepaint.cjs validates 210 model/kit combinations;
interface.cjs covers menu input and context recovery; actual GLSL ES compilation
and a native EGL showroom rendering were used. Browser/device-specific FPS and
speaker sound quality are not measured here.
