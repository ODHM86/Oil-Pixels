CREATE TABLE IF NOT EXISTS sf_telemetry (
 well_id INT UNSIGNED NOT NULL,
 stream ENUM('production','drilling') NOT NULL,
 sampled_at DATETIME NOT NULL,
 received_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 quality ENUM('good','uncertain','bad') NOT NULL,
 readings JSON NOT NULL,
 PRIMARY KEY(well_id,stream,sampled_at),
 INDEX(sampled_at),
 FOREIGN KEY(well_id) REFERENCES sf_wells(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
