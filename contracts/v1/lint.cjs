const path = require('node:path');
const SwaggerParser = require('@apidevtools/swagger-parser');

SwaggerParser.validate(path.join(__dirname, 'openapi.json'))
  .then(api => console.log(`Validated OpenAPI ${api.openapi}: ${api.info.version}`))
  .catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
