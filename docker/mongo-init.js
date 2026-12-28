// Runs once on first initialization of an empty data volume.
// The root user is created by MONGO_INITDB_ROOT_USERNAME/PASSWORD env vars;
// backend authenticates as that root user (authSource=admin). Do not hardcode
// additional credentials here. NOTE: changing MONGO_INITDB_ROOT_PASSWORD later
// has no effect on an existing volume — rotate inside mongosh instead.
db.createCollection("users");
db.createCollection("organizations");
db.createCollection("applications");
db.createCollection("securityevents");
db.createCollection("alerts");
db.createCollection("refreshsessions");
