import Joi from 'joi';

export const healthQuerySchema = {
  query: Joi.object({
    deep: Joi.boolean().truthy('true', '1').falsy('false', '0').default(false),
    strict: Joi.boolean().truthy('true', '1').falsy('false', '0').default(false)
  })
};
