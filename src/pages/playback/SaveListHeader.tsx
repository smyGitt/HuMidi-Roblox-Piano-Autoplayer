/** The column-header row of the saves list: "#", "Play" (the checkbox column), "Title" and "Last used", with a hairline divider under it. */
export function SaveListHeader() {
  return (
    <div role="row" className="save-list-header">
      <span role="columnheader" className="save-list-header__cell">
        #
      </span>
      <span role="columnheader" className="save-list-header__cell save-list-header__cell--center">
        Play
      </span>
      <span role="columnheader" className="save-list-header__cell">
        Title
      </span>
      <span role="columnheader" className="save-list-header__cell save-list-header__cell--time">
        Last used
      </span>
      <span role="columnheader" className="save-list-header__cell" />
    </div>
  );
}
