-- Only runs during creation of the dedicated PostgreSQL volume.
\set ON_ERROR_STOP on
\getenv app_password STUDIO_DB_PASSWORD
CREATE ROLE studio LOGIN PASSWORD :'app_password' NOSUPERUSER NOCREATEDB NOCREATEROLE;
CREATE SCHEMA studio AUTHORIZATION studio;
ALTER ROLE studio SET search_path TO studio;
