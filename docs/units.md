# Engineering units and equations

In **Inputs**, choose **Field** or **Metric**. The preset applies across the seven engineering modules on this browser for the signed-in account. Open **Customize units** to change individual quantities. For example, select Metric, then choose **in** for pipe dimensions and **MPa abs** for pressure. These choices also apply when loading well readings or opening a saved case. Clearing the browser’s site data resets the preference to Field.

Changing a unit converts the value already in the editor, including unsaved edits. Input ranges, results, case comparisons, chart axes and tooltips, computed rows and engineering CSV exports follow the selection. A change of units alone requires no new calculation. After editing an input, use **Run calculation** before comparing, saving or exporting the new result. **Reset** restores example inputs and keeps your units.

Each module displays its main equation with the current unit basis. Open **Equation notes and sources** for variable definitions, supporting equations, assumptions and references. Displayed coefficients are rounded. Supporting correlations and validation messages may identify their native field or SI units. See [Engineering calculations](engineering.md) for implementation details and limits.

## Conventions

| Quantity | Field | Metric | Other options |
| --- | --- | --- | --- |
| Absolute pressure | psia | bara | kPa abs, MPa abs |
| Pressure difference | psi | bar | kPa, MPa, linked to pressure |
| Temperature | °F | °C | K |
| Length, depth and head | ft | m | Velocity and pressure gradient follow length |
| Bore and roughness | in | mm | cm |
| Liquid rate | STB/d | m³/d | m³/h |
| Standard gas rate | Mscf/d | Sm³/d | MMscf/d |
| Solution and produced GOR | scf/STB | Sm³/m³ | Mscf/STB |
| Stock-tank volume | STB | m³ | MSTB, MMSTB |
| Reservoir volume | rb | rm³ | |
| Oil formation volume factor | rb/STB | rm³/m³ | |
| Gas formation volume factor | rb/Mscf | rm³/Sm³ | |
| Area | acres | ha | km², m² |
| Surface tension | dyn/cm | mN/m | N/m |
| Density | kg/m³ | kg/m³ | lb/ft³, g/cm³ |
| Viscosity | cP | mPa·s | Pa·s |
| Shaft power | kW | kW | mechanical hp |
| Saturation, water cut, recovery, porosity and efficiency | % | % | fraction |
| Nominal annual decline | %/yr | %/yr | 1/yr |

- All absolute pressures require an absolute reading. Add local atmospheric pressure to a gauge reading first. The productivity index uses the selected liquid rate per unit of differential pressure.
- Gas volumes retain the same standard conditions of 60 °F and 14.7 psia. Changing to Sm³ only changes the volume unit. A meter using a different reference state needs a separate correction. M means one thousand and MM means one million in the field volume labels.
- Oil gravity remains in °API. Specific gravities are relative to air or water as labeled. Measured depth (MD) follows the length unit. The forecast horizon is always a whole number of months.
- The calculation engine and saved cases retain their original field-unit inputs and output conventions. Browser-side conversions leave the source data intact. Only unit preferences are stored locally by the unit selector. The production and well-log importers have their own unit settings.

## Verification

Run `node tests/units.js` from the project root with Node.js and the PHP CLI available. Set `PHP_BINARY` if the PHP CLI is outside the command path. No database or npm package is required. The tests exercise the PHP schema and default results for all seven modules, including form limits, unit round trips, axes, exports and equation coefficients. Run `php tests/engineering.php` separately for the model calculations.
