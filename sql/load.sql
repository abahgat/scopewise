-- ScopeWise — manual load script for Snowsight.
-- Assumes schema.sql has been applied (SCOPEWISE.PUBLIC objects exist).
-- Run this file one statement at a time in Snowsight, or via snowsql -f.

USE DATABASE SCOPEWISE;
USE SCHEMA PUBLIC;
USE WAREHOUSE COMPUTE_WH;

-- Stage CSVs from the local ./data directory.
-- PUT paths are relative to the SnowSQL/driver cwd.
PUT file://data/employees.csv       @SCOPEWISE_STAGE/employees/       OVERWRITE = TRUE AUTO_COMPRESS = TRUE;
PUT file://data/raw_trips.csv       @SCOPEWISE_STAGE/raw_trips/       OVERWRITE = TRUE AUTO_COMPRESS = TRUE;
PUT file://data/enriched_trips.csv  @SCOPEWISE_STAGE/enriched_trips/  OVERWRITE = TRUE AUTO_COMPRESS = TRUE;

-- Clear any previous load so reruns are idempotent.
TRUNCATE TABLE EMPLOYEES;
TRUNCATE TABLE RAW_TRIPS;
TRUNCATE TABLE ENRICHED_TRIPS;

COPY INTO EMPLOYEES (employee_id, employee_name, department, home_airport)
    FROM @SCOPEWISE_STAGE/employees/
    FILE_FORMAT = (FORMAT_NAME = SCOPEWISE_CSV)
    ON_ERROR = 'ABORT_STATEMENT';

COPY INTO RAW_TRIPS (
    trip_id, employee_id, employee_name, department, home_airport,
    origin_iata, destination_iata, carrier_iata, flight_number,
    departure_date, class_of_service, booking_channel, cost_usd, purpose
)
FROM @SCOPEWISE_STAGE/raw_trips/
FILE_FORMAT = (FORMAT_NAME = SCOPEWISE_CSV)
ON_ERROR = 'ABORT_STATEMENT';

COPY INTO ENRICHED_TRIPS (
    trip_id, employee_id, employee_name, department, home_airport,
    origin_iata, destination_iata, carrier_iata, flight_number,
    departure_date, class_of_service, booking_channel, cost_usd, purpose,
    emissions_kg_co2e, emissions_source, tim_model_version, enriched_at,
    typical_emissions_kg_co2e
)
FROM @SCOPEWISE_STAGE/enriched_trips/
FILE_FORMAT = (FORMAT_NAME = SCOPEWISE_CSV)
ON_ERROR = 'ABORT_STATEMENT';

-- Integrity check: every enriched row must be TIM_SPECIFIC.
SELECT
    COUNT(*) AS total_rows,
    SUM(IFF(emissions_source = 'TIM_SPECIFIC', 1, 0)) AS tim_specific_rows,
    SUM(IFF(emissions_source <> 'TIM_SPECIFIC', 1, 0)) AS fallback_rows
FROM ENRICHED_TRIPS;

-- Smoke test the exec summary view.
SELECT * FROM V_EXEC_SUMMARY;
