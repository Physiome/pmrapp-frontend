describe('Login page', () => {
  beforeEach(() => {
    cy.visit('/login');
  });

  it('has the correct title.', () => {
    cy.title().should('include', 'Login');
    cy.title().should('include', 'Physiome Model Repository');
  });

  it('renders an <h1> element.', () => {
    cy.get('h1').should('exist');
    cy.get('h1').should('contain.text', 'Login');
  });

  // CI builds without VITE_PASSWORD_LOGIN_ENABLED, so only GitHub sign-in is shown.
  it('shows only GitHub sign-in.', () => {
    cy.contains('button', 'Continue with GitHub').should('be.visible');
    cy.get('input[type="password"]').should('not.exist');
    cy.contains('or sign in with a PMR account').should('not.exist');
  });
});
