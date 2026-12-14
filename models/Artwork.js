var Artwork=Function.extend(Object, function () {
	var _=this(Artwork);
	Artwork=_[Artwork];

	function Artwork() {
		_['base'].apply(this, arguments);
		this.History=[];
		_(this).m_selectedId=null;
		_(this).m_listeners=[];
	}

	_['public'].Subscribe=function (listener) {
		_(this).m_listeners.push(listener);
		return () => _(this).m_listeners=_(this).m_listeners.filter((entry) => entry!==listener);
	};

	_['public'].NotifyChanged=function () {
		for (let listener of _(this).m_listeners) {
			try {
				listener();
			}
			catch (error) {
				ThrowHelper.Report(error, 'Artwork update failed:');
			}
		}
	};

	_['public'].GetActiveMedia=function () {
		return this.History.find((item) => item.Id===_(this).m_selectedId)??null;
	};

	_['public'].GetCurrentMedia=function () {
		return this.GetActiveMedia()??this.History[0]??null;
	};

	_['public'].SelectVersion=function (id) {
		let media=this.History.find((item) => item.Id===id);
		if (null==media) {
			return null;
		}
		_(this).m_selectedId=media.Id;
		this.NotifyChanged();
		return media;
	};

	_['public'].Add=function (value) {
		let media=this.ToMedia(value);
		if (media instanceof Media) {
			if (false===this.History.includes(media)) {
				this.History=[media, ...this.History];
			}
			_(this).m_selectedId=media.Id;
		}
		this.NotifyChanged();
		return media;
	};

	_['public'].GetLegacyMedia=async function (media) {
		if (null==media) {
			return null;
		}
		return {...media.toJSON(), base64: null!=media.Data?await media.ToBase64():undefined};
	};

	_['public'].ToMedia=function (value) {
		if ((null==value)||(value instanceof Media)) {
			return value;
		}
		return this.History.find((entry) => entry.Id===value.id)??Media.From(value);
	};

	_['public'].History=null;
	_['protected'].m_selectedId=null;
	_['protected'].m_listeners=null;
});
