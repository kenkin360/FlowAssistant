var Artwork=Function.extend(Object, function () {
	var _=this(Artwork);
	Artwork=_[Artwork];

	function Artwork(getImageService, getVideoService, onSelected) {
		_['base'].apply(this, arguments);
		this.History=[];
		let $this=_(this);
		$this.m_selectedId=null;
		$this.m_listeners=[];
		$this.m_getImageService=getImageService;
		$this.m_getVideoService=getVideoService;
		$this.m_onSelected=onSelected;
		$this.m_disposed=false;
	}

	_['public'].Subscribe=function (listener) {
		(_(this).m_listeners).push(listener);
		return () => _(this).m_listeners=(_(this).m_listeners).filter((entry) => entry!==listener);
	};

	_['public'].NotifyChanged=function () {
		for (let listener of _(this).m_listeners) {
			try {
				listener();
			}
			catch (error) {
				(ThrowHelper.Log).call(Debugger.Default, error);
			}
		}
	};

	_['public'].GetActiveMedia=function () {
		return (this.History).find((item) => item.Id===_(this).m_selectedId)??null;
	};

	_['public'].GetCurrentMedia=function () {
		return this.GetActiveMedia()??(this.History)[0]??null;
	};

	_['public'].SelectVersion=function (id) {
		let media=(this.History).find((item) => item.Id===id);
		if (null==media) {
			return null;
		}
		_(this).m_selectedId=media.Id;
		this.NotifyChanged();
		return media;
	};

	_['public'].Add=function (value) {
		if (true===_(this).m_disposed) {
			(ThrowHelper.Throw).call(Debugger.Default, 'Artwork was closed.');
		}
		let media=this.ToMedia(value);
		if (media instanceof Media) {
			if (false===(this.History).includes(media)) {
				this.History=[media, ...this.History];
			}
			_(this).m_selectedId=media.Id;
		}
		this.NotifyChanged();
		return media;
	};

	_['public'].SelectImage=async function () {
		let image=await (_(this).m_getImageService()).Select();
		if (null!=image) {
			this.Add(image);
			_(this).m_onSelected?.('Media selected', image);
		}
		return image;
	};

	_['public'].CaptureImage=async function () {
		let image=await (_(this).m_getImageService()).Capture();
		if (null!=image) {
			this.Add(image);
			_(this).m_onSelected?.('Camera image captured', image);
		}
		return image;
	};

	_['public'].Download=function () {
		let selected=this.GetActiveMedia();
		if (selected instanceof Media.Video) {
			return (_(this).m_getVideoService()).Download(selected);
		}
		if (selected instanceof Media.Image) {
			return (_(this).m_getImageService()).Download(selected);
		}
		return null;
	};

	_['public'].Dispose=function () {
		let $this=_(this);
		$this.m_disposed=true;
		$this.m_listeners=[];
		this.History=[];
		$this.m_selectedId=null;
	};

	_['public'].IsDisposed=function () {
		return _(this).m_disposed;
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
		return (this.History).find((entry) => entry.Id===value.id)??Media.From(value);
	};

	_['public'].History=null;

	_['protected'].m_selectedId=null;
	_['protected'].m_listeners=null;
	_['protected'].m_getImageService=null;
	_['protected'].m_getVideoService=null;
	_['protected'].m_onSelected=null;
	_['protected'].m_disposed=false;
});
