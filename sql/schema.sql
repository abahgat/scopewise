-- ScopeWise — Snowflake DDL
-- Idempotent: DROP IF EXISTS + CREATE. Safe to re-run.
-- Run with: snowsql -f sql/schema.sql  (or via scripts/bootstrap-snowflake.ts)

CREATE DATABASE IF NOT EXISTS SCOPEWISE;
USE DATABASE SCOPEWISE;
CREATE SCHEMA IF NOT EXISTS PUBLIC;
USE SCHEMA PUBLIC;

-- File format shared by all CSV loads.
CREATE OR REPLACE FILE FORMAT SCOPEWISE_CSV
    TYPE = CSV
    FIELD_DELIMITER = ','
    SKIP_HEADER = 1
    FIELD_OPTIONALLY_ENCLOSED_BY = '"'
    NULL_IF = ('NULL', 'null', '')
    EMPTY_FIELD_AS_NULL = TRUE;

CREATE STAGE IF NOT EXISTS SCOPEWISE_STAGE
    FILE_FORMAT = SCOPEWISE_CSV;

-- ----------------------------------------------------------------------------
-- Dimension: EMPLOYEES
-- ----------------------------------------------------------------------------
DROP TABLE IF EXISTS EMPLOYEES;
CREATE TABLE EMPLOYEES (
    employee_id   STRING PRIMARY KEY,
    employee_name STRING NOT NULL,
    department    STRING NOT NULL,
    home_airport  STRING NOT NULL
);

-- ----------------------------------------------------------------------------
-- Dimension: AIRPORTS
-- ----------------------------------------------------------------------------
DROP TABLE IF EXISTS AIRPORTS;
CREATE TABLE AIRPORTS (
    iata    STRING PRIMARY KEY,
    city    STRING NOT NULL,
    country STRING NOT NULL,
    lat     FLOAT  NOT NULL,
    lon     FLOAT  NOT NULL
);

INSERT INTO AIRPORTS (iata, city, country, lat, lon) VALUES
    ('JFK', 'New York',       'United States',    40.6413,  -73.7781),
    ('EWR', 'Newark',          'United States',    40.6925,  -74.1687),
    ('LGA', 'New York',        'United States',    40.7769,  -73.8740),
    ('LAX', 'Los Angeles',     'United States',    33.9425, -118.4081),
    ('SFO', 'San Francisco',   'United States',    37.6213, -122.3790),
    ('SEA', 'Seattle',         'United States',    47.4502, -122.3088),
    ('ORD', 'Chicago',         'United States',    41.9742,  -87.9073),
    ('ATL', 'Atlanta',         'United States',    33.6407,  -84.4277),
    ('DFW', 'Dallas',          'United States',    32.8998,  -97.0403),
    ('IAH', 'Houston',         'United States',    29.9902,  -95.3368),
    ('IAD', 'Washington',      'United States',    38.9531,  -77.4565),
    ('BOS', 'Boston',          'United States',    42.3656,  -71.0096),
    ('MIA', 'Miami',           'United States',    25.7959,  -80.2870),
    ('DTW', 'Detroit',         'United States',    42.2162,  -83.3554),
    ('MSP', 'Minneapolis',     'United States',    44.8848,  -93.2223),
    ('DEN', 'Denver',          'United States',    39.8561, -104.6737),
    ('LAS', 'Las Vegas',       'United States',    36.0840, -115.1537),
    ('LHR', 'London',          'United Kingdom',   51.4700,   -0.4543),
    ('CDG', 'Paris',           'France',           49.0097,    2.5479),
    ('FRA', 'Frankfurt',       'Germany',          50.0379,    8.5622),
    ('AMS', 'Amsterdam',       'Netherlands',      52.3086,    4.7639),
    ('MUC', 'Munich',          'Germany',          48.3538,   11.7861),
    ('MAD', 'Madrid',          'Spain',            40.4983,   -3.5676),
    ('FCO', 'Rome',            'Italy',            41.8003,   12.2389),
    ('ZRH', 'Zurich',          'Switzerland',      47.4647,    8.5492),
    ('DUB', 'Dublin',          'Ireland',          53.4213,   -6.2701),
    ('CPH', 'Copenhagen',      'Denmark',          55.6181,   12.6561),
    ('ARN', 'Stockholm',       'Sweden',           59.6519,   17.9186),
    ('IST', 'Istanbul',        'Turkey',           41.2753,   28.7519),
    ('DXB', 'Dubai',           'United Arab Emirates', 25.2528, 55.3644),
    ('DOH', 'Doha',            'Qatar',            25.2731,   51.6080),
    ('AUH', 'Abu Dhabi',       'United Arab Emirates', 24.4330, 54.6511),
    ('JED', 'Jeddah',          'Saudi Arabia',     21.6702,   39.1528),
    ('TLV', 'Tel Aviv',        'Israel',           32.0055,   34.8854),
    ('CAI', 'Cairo',           'Egypt',            30.1219,   31.4056),
    ('ADD', 'Addis Ababa',     'Ethiopia',          8.9778,   38.7993),
    ('NBO', 'Nairobi',         'Kenya',            -1.3192,   36.9278),
    ('JNB', 'Johannesburg',    'South Africa',    -26.1337,   28.2421),
    ('BOM', 'Mumbai',          'India',            19.0896,   72.8656),
    ('DEL', 'Delhi',           'India',            28.5562,   77.1000),
    ('BKK', 'Bangkok',         'Thailand',         13.6811,  100.7475),
    ('SIN', 'Singapore',       'Singapore',         1.3644,  103.9915),
    ('HKG', 'Hong Kong',       'Hong Kong',        22.3080,  113.9185),
    ('NRT', 'Tokyo-Narita',    'Japan',            35.7720,  140.3929),
    ('HND', 'Tokyo-Haneda',    'Japan',            35.5494,  139.7798),
    ('ICN', 'Seoul',           'South Korea',      37.4602,  126.4407),
    ('PEK', 'Beijing',         'China',            40.0801,  116.5846),
    ('PVG', 'Shanghai',        'China',            31.1443,  121.8083),
    ('TPE', 'Taipei',          'Taiwan',           25.0777,  121.2328),
    ('MNL', 'Manila',          'Philippines',      14.5086,  121.0194),
    ('SGN', 'Ho Chi Minh City', 'Vietnam',         10.8189,  106.6519),
    ('SYD', 'Sydney',          'Australia',       -33.9399,  151.1753),
    ('MEL', 'Melbourne',       'Australia',       -37.6690,  144.8410),
    ('AKL', 'Auckland',        'New Zealand',     -37.0082,  174.7850),
    ('GRU', 'Sao Paulo',       'Brazil',          -23.4356,  -46.4731),
    ('YYZ', 'Toronto',         'Canada',           43.6777,  -79.6248);

-- ----------------------------------------------------------------------------
-- Fact: RAW_TRIPS  (mirrors RawTrip)
-- ----------------------------------------------------------------------------
DROP TABLE IF EXISTS RAW_TRIPS;
CREATE TABLE RAW_TRIPS (
    trip_id           STRING PRIMARY KEY,
    employee_id       STRING NOT NULL,
    employee_name     STRING NOT NULL,
    department        STRING NOT NULL,
    home_airport      STRING NOT NULL,
    origin_iata       STRING NOT NULL,
    destination_iata  STRING NOT NULL,
    carrier_iata      STRING NOT NULL,
    flight_number     STRING NOT NULL,
    departure_date    DATE   NOT NULL,
    class_of_service  STRING NOT NULL,
    booking_channel   STRING NOT NULL,
    cost_usd          NUMBER(10,2) NOT NULL,
    purpose           STRING NOT NULL
);

-- ----------------------------------------------------------------------------
-- Fact: ENRICHED_TRIPS  (mirrors EnrichedTrip)
-- ----------------------------------------------------------------------------
DROP TABLE IF EXISTS ENRICHED_TRIPS;
CREATE TABLE ENRICHED_TRIPS (
    trip_id                    STRING PRIMARY KEY,
    employee_id                STRING NOT NULL,
    employee_name              STRING NOT NULL,
    department                 STRING NOT NULL,
    home_airport               STRING NOT NULL,
    origin_iata                STRING NOT NULL,
    destination_iata           STRING NOT NULL,
    carrier_iata               STRING NOT NULL,
    flight_number              STRING NOT NULL,
    departure_date             DATE   NOT NULL,
    class_of_service           STRING NOT NULL,
    booking_channel            STRING NOT NULL,
    cost_usd                   NUMBER(10,2) NOT NULL,
    purpose                    STRING NOT NULL,
    emissions_kg_co2e          NUMBER(12,3) NOT NULL,
    emissions_source           STRING NOT NULL,
    tim_model_version          STRING NOT NULL,
    enriched_at                TIMESTAMP_NTZ NOT NULL,
    -- Cabin-agnostic baseline from Google TIM `computeTypicalFlightEmissions`.
    -- Nullable: Google may have no typical data for a given route.
    typical_emissions_kg_co2e  FLOAT
);

-- ----------------------------------------------------------------------------
-- View: V_EXEC_SUMMARY
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW V_EXEC_SUMMARY AS
SELECT
    SUM(emissions_kg_co2e) / 1000.0                                AS total_tco2e,
    COUNT(*)                                                        AS flight_count,
    COUNT(DISTINCT employee_id)                                     AS employee_count,
    (SUM(emissions_kg_co2e) / NULLIF(COUNT(DISTINCT employee_id),0)) AS kg_per_employee,
    MIN(departure_date)                                             AS period_start,
    MAX(departure_date)                                             AS period_end,
    SUM(cost_usd)                                                    AS total_cost_usd
FROM ENRICHED_TRIPS;

-- ----------------------------------------------------------------------------
-- View: V_DEPT_EMISSIONS_MONTHLY  (dept x month rollup)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW V_DEPT_EMISSIONS_MONTHLY AS
SELECT
    department,
    TO_CHAR(DATE_TRUNC('month', departure_date), 'YYYY-MM') AS month,
    SUM(emissions_kg_co2e) AS total_kg,
    COUNT(*)               AS flight_count,
    COUNT(DISTINCT employee_id) AS employee_count,
    SUM(emissions_kg_co2e) / NULLIF(COUNT(DISTINCT employee_id), 0) AS kg_per_employee
FROM ENRICHED_TRIPS
GROUP BY department, DATE_TRUNC('month', departure_date);

-- ----------------------------------------------------------------------------
-- View: V_TOP_ROUTES  (route totals + % of company total)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW V_TOP_ROUTES AS
WITH total AS (
    SELECT SUM(emissions_kg_co2e) AS company_total FROM ENRICHED_TRIPS
)
SELECT
    e.origin_iata      AS origin,
    e.destination_iata AS destination,
    COUNT(*)           AS flights,
    SUM(e.emissions_kg_co2e) AS total_kg,
    100.0 * SUM(e.emissions_kg_co2e) / NULLIF(t.company_total, 0) AS pct_of_total
FROM ENRICHED_TRIPS e
CROSS JOIN total t
GROUP BY e.origin_iata, e.destination_iata, t.company_total
ORDER BY total_kg DESC;

-- ----------------------------------------------------------------------------
-- View: V_CLASS_BREAKDOWN_MONTHLY  (month x class_of_service)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW V_CLASS_BREAKDOWN_MONTHLY AS
SELECT
    TO_CHAR(DATE_TRUNC('month', departure_date), 'YYYY-MM') AS month,
    class_of_service,
    SUM(emissions_kg_co2e) AS total_kg,
    COUNT(*)               AS flight_count
FROM ENRICHED_TRIPS
GROUP BY DATE_TRUNC('month', departure_date), class_of_service;

-- ----------------------------------------------------------------------------
-- View: V_ROUTE_DELTAS  (actual vs cabin-agnostic typical, per origin-destination)
--
-- Only includes routes where at least one row has a non-null
-- `typical_emissions_kg_co2e` (i.e. Google TIM returned a baseline for it).
-- `avg_ratio` is the emissions-weighted ratio actual/typical across legs with
-- typical data; routes with no typical rows are excluded entirely.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE VIEW V_ROUTE_DELTAS AS
WITH total AS (
    SELECT SUM(emissions_kg_co2e) AS company_total FROM ENRICHED_TRIPS
),
route_totals AS (
    SELECT
        origin_iata      AS origin,
        destination_iata AS destination,
        COUNT(*)                                 AS flights,
        SUM(emissions_kg_co2e)                   AS total_actual_kg,
        SUM(typical_emissions_kg_co2e)           AS total_typical_kg,
        COUNT(typical_emissions_kg_co2e)         AS typical_leg_count
    FROM ENRICHED_TRIPS
    GROUP BY origin_iata, destination_iata
)
SELECT
    r.origin,
    r.destination,
    r.flights,
    r.total_actual_kg,
    r.total_typical_kg,
    r.total_actual_kg / NULLIF(r.total_typical_kg, 0)                     AS avg_ratio,
    100.0 * r.total_actual_kg / NULLIF(t.company_total, 0)                AS pct_of_total
FROM route_totals r
CROSS JOIN total t
WHERE r.typical_leg_count > 0
ORDER BY r.total_actual_kg DESC;
