# Field intelligence

Use **Modeling → Field intelligence** or **Analyze rates** in the production workspace. The computations run locally in JavaScript, without external model credentials or sending field data to a third-party service. The authenticated server supplies the selected field records and engineering calculations.

## Production and logs

- **Production history** uses daily oil, gas, water, water cut or GOR from the selected range. Choose a well or the aggregate. Open from the filtered production log to retain its reservoir. Three observations predict the next calendar day. Missing measurements break that sequence. At least 12 complete pairs are needed.
- **Well log curves** uses the first 5,000 depths of a named log. Select a target. Up to six other curves at the same depth form the inputs. Only complete measurements are evaluated. Do not treat this exercise as evidence for other wells or a missing formation.
- **EIA · US oil** uses 1,281 observations from January 1920 through September 2026, expressed as monthly average thousand barrels per day. Each training example uses the preceding three months. The [EIA workbook](https://www.eia.gov/dnav/pet/hist_xls/MCRFPUS2m.xls) is national, so its output is separate from any well or field.
- **SEG · Well logs** estimates average neutron-density porosity using gamma ray, log resistivity, the neutron-density difference and photoelectric factor. The 471 samples are from the SHRIMPLIN well in [Hall's SEG tutorial](https://github.com/seg/tutorials-2016/tree/master/1610_Facies_classification). The model excludes the facies label. See [data provenance](../public/samples/SOURCES.txt) for the sources and transformations.

## Training and evaluation

Chronological or depth-ordered evaluation uses the first 80% of pairs for training and the remainder for testing. The one-step time series uses observed lags, including observations from earlier test steps. Curve validation predicts withheld targets using other curves at the same depths. The comparison repeats the prior observed target. This baseline assumes the preceding observation is available. Neither test measures the error of a multi-step forecast or a long missing interval.

The neural regressor uses a deterministic hidden layer following the random-feature approach in [Huang, Zhu and Siew](https://www.sciencedirect.com/science/article/pii/S0925231206000385). Each predictor is standardized on training rows, with standardized values clipped to ±8. Hidden features are tanh(Wx + b). The design matrix concatenates a constant, linear inputs and between 7 and 24 hidden features. Least squares fits output weights to standardized targets. Diagonal penalties are 0 for the intercept, 0.000005 times the training count on linear coefficients and 0.0005 times the count on hidden coefficients. The output is transformed back to the target units.

Mean absolute error is the mean of |observation − estimate| on withheld rows. Lower is better. The residual table ranks the largest absolute discrepancies and preserves their signs. Download **Evaluation CSV** for the predictions. A one-period estimate is shown for time series when the last three values are available. Its fit includes all complete pairs. The estimate is unconstrained and can be physically implausible. Review measurements and avoid using the estimate for operating decisions. On both bundled examples the previous-value comparison had lower error in this release.

## Other uses

- **All seven engineering modules** offer **Neural sensitivity analysis**. Vary an input up to ±15% subject to its limits. At zero, use an absolute range based on the field limits. Seven solver evaluations train the local response and the third and seventh of nine ordered evaluations are withheld. The model searches 101 evenly spaced candidates for the nearest output to a target. The physics solver independently evaluates the chosen candidate and lists warnings. Copying the input updates an unsaved form. Run the calculation again and review its physical validity. A one-dimensional search cannot establish a global optimum.
- **Digital twin** applies local signal review to measured or simulated series. **Surface network** compares a local response with a physical rate sweep. **Geomodeling** can fill missing permeability from complete controls when enough measurements exist. See each module guide for its assumptions.
- **Spreadsheet preview** flags unusual numeric cells within a given well and column in a batch. Groups with at least 12 samples and nonzero median absolute deviation use a modified z-score of 0.67449 × |x − median| / MAD. Scores above 4.5 are shown for review. This check is statistical. It never changes accepted values or overrides import validation.
- **Paper library** offers **Similar on this page**. Term frequency and inverse document frequency are fitted to visible titles. Up to five positive cosine similarities are listed. This is a lexical ranking of titles, without access to paper full text.

The software does not use predictions to modify accounts, sign packages, write measurements, command plant equipment or bypass verification.
