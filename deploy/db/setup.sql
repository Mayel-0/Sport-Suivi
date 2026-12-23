-- À lancer en superutilisateur sur le PostgreSQL de la VM, avec -v mdp='...' (voir README).
-- Base et rôle dédiés : le portfolio n'y a aucun accès, et inversement.
CREATE ROLE sport_app LOGIN PASSWORD :'mdp';
CREATE DATABASE sport_suivi OWNER sport_app;
REVOKE ALL ON DATABASE sport_suivi FROM PUBLIC;
